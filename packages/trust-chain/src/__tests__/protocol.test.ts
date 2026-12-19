import { describe, expect, it } from "vitest";
import { deployProtocol, expectRevert, parseEther, PRICE_ONE } from "./helpers.js";

const Status = { None: 0, Active: 1, Paused: 2, Slashed: 3 } as const;

describe("ManagerRegistry", () => {
  it("accepts MIN_BOND and rejects MIN_BOND - 1", async () => {
    const p = await deployProtocol();
    const extra = p.userA; // not yet a manager
    const min = (await p.registry.read.MIN_BOND()) as bigint;
    expect(min).toBe(parseEther("1000"));

    await p.trust.write.transfer([extra.account!.address, min], {
      account: p.ecosystem.account!,
    });
    await p.trust.write.approve([p.addresses.registry, min], {
      account: extra.account!,
    });
    await expectRevert(
      p.registry.write.registerWithBond([min - 1n], { account: extra.account! }),
    );
    await p.registry.write.registerWithBond([min], { account: extra.account! });
    expect(await p.registry.read.isActive([extra.account!.address])).toBe(true);
  });

  it("slash moves the bond to treasury and blocks trading", async () => {
    const p = await deployProtocol();
    const manager = p.managerA.account!.address;
    const before = (await p.trust.read.balanceOf([
      p.treasury.account!.address,
    ])) as bigint;
    const bond = (await p.registry.read.bondOf([manager])) as bigint;
    await p.registry.write.slash([manager], { account: p.owner.account! });
    expect(await p.registry.read.statusOf([manager])).toBe(Status.Slashed);
    expect(await p.registry.read.bondOf([manager])).toBe(0n);
    const after = (await p.trust.read.balanceOf([
      p.treasury.account!.address,
    ])) as bigint;
    expect(after - before).toBe(bond);
  });
});

describe("TrustAllocator", () => {
  it("stores manager bps plus cash remainder equal to 10_000", async () => {
    const p = await deployProtocol();
    await p.vault.write.setAllocation(
      [
        [p.managerA.account!.address, p.managerB.account!.address],
        [4_000n, 4_000n],
      ],
      { account: p.userA.account! },
    );
    const user = p.userA.account!.address;
    expect(await p.allocator.read.cashBps([user])).toBe(2_000n);
    expect(await p.allocator.read.allocationSum([user])).toBe(10_000n);
  });

  it("rejects 10_001 bps", async () => {
    const p = await deployProtocol();
    await p.vault.write.deposit([parseEther("10000"), p.userA.account!.address], {
      account: p.userA.account!,
    });
    await expectRevert(
      p.vault.write.setAllocation(
        [
          [p.managerA.account!.address, p.managerB.account!.address],
          [5_000n, 5_001n],
        ],
        { account: p.userA.account! },
      ),
    );
  });
});

describe("TrustVault shares", () => {
  it("mints shares on deposit and burns them on redeem", async () => {
    const p = await deployProtocol();
    const user = p.userA.account!.address;
    const assets = parseEther("10000");
    await p.vault.write.deposit([assets, user], { account: p.userA.account! });
    expect(await p.vault.read.balanceOf([user])).toBe(assets);
    expect(await p.vault.read.assetsOf([user])).toBe(assets);
    expect(await p.vault.read.totalAssets()).toBe(assets);

    await p.vault.write.redeem([assets, user, user], { account: p.userA.account! });
    expect(await p.vault.read.balanceOf([user])).toBe(0n);
    expect(await p.vault.read.assetsOf([user])).toBe(0n);
    expect(await p.asset.read.balanceOf([p.addresses.vault])).toBe(0n);
  });
});

describe("sleeve isolation", () => {
  it("keeps a cash depositor whole when another depositor's manager loses value", async () => {
    const p = await deployProtocol();
    const a = p.userA.account!.address;
    const b = p.userB.account!.address;
    const assets = parseEther("10000");

    await p.vault.write.deposit([assets, a], { account: p.userA.account! });
    await p.vault.write.deposit([assets, b], { account: p.userB.account! });

    await p.vault.write.setAllocation(
      [[p.managerA.account!.address], [10_000n]],
      { account: p.userA.account! },
    );
    // user B stays 100% cash (default)

    await p.router.write.executeSpot(
      [
        {
          tokenIn: p.addresses.asset,
          tokenOut: p.addresses.weth,
          sleevePercentBps: 2_000,
          maxSlippageBps: 50,
          leverageBps: 10_000,
        },
      ],
      { account: p.managerA.account! },
    );

    // WETH mark goes to 50% — only user A's sleeve holds WETH.
    await p.oracle.write.setPrice([p.addresses.weth, PRICE_ONE / 2n], {
      account: p.owner.account!,
    });
    await p.vault.write.refreshSleeve([p.managerA.account!.address]);

    const navA = (await p.vault.read.assetsOf([a])) as bigint;
    const navB = (await p.vault.read.assetsOf([b])) as bigint;
    expect(navB).toBe(assets);
    // 20% of A's sleeve was WETH; a 50% WETH drop is a 10% sleeve loss.
    expect(navA).toBe(parseEther("9000"));
  });
});

describe("RiskGuard limits enforced by vault/router", () => {
  async function primed() {
    const p = await deployProtocol();
    const user = p.userA.account!.address;
    await p.vault.write.deposit([parseEther("10000"), user], {
      account: p.userA.account!,
    });
    await p.vault.write.setAllocation(
      [[p.managerA.account!.address], [10_000n]],
      { account: p.userA.account! },
    );
    return p;
  }

  it("allows a 2_000 bps position and rejects 2_001", async () => {
    const p = await primed();
    await p.router.write.executeSpot(
      [
        {
          tokenIn: p.addresses.asset,
          tokenOut: p.addresses.weth,
          sleevePercentBps: 2_000,
          maxSlippageBps: 50,
          leverageBps: 10_000,
        },
      ],
      { account: p.managerA.account! },
    );
    const nav = (await p.vault.read.sleeveNav([
      p.managerA.account!.address,
    ])) as bigint;
    expect(nav).toBe(parseEther("10000"));

    const p2 = await primed();
    await expectRevert(
      p2.router.write.executeSpot(
        [
          {
            tokenIn: p2.addresses.asset,
            tokenOut: p2.addresses.weth,
            sleevePercentBps: 2_001,
            maxSlippageBps: 50,
            leverageBps: 10_000,
          },
        ],
        { account: p2.managerA.account! },
      ),
    );
  });

  it("rejects a token that is not on the allowlist", async () => {
    const p = await primed();
    await expectRevert(
      p.router.write.executeSpot(
        [
          {
            tokenIn: p.addresses.asset,
            tokenOut: p.addresses.rogue,
            sleevePercentBps: 1_000,
            maxSlippageBps: 50,
            leverageBps: 10_000,
          },
        ],
        { account: p.managerA.account! },
      ),
    );
  });

  it("allows 50 bps slippage and rejects 51", async () => {
    const ok = await primed();
    await ok.venue.write.setExtraSlippageBps([50n], {
      account: ok.owner.account!,
    });
    await ok.router.write.executeSpot(
      [
        {
          tokenIn: ok.addresses.asset,
          tokenOut: ok.addresses.weth,
          sleevePercentBps: 1_000,
          maxSlippageBps: 50,
          leverageBps: 10_000,
        },
      ],
      { account: ok.managerA.account! },
    );

    const bad = await primed();
    await bad.venue.write.setExtraSlippageBps([51n], {
      account: bad.owner.account!,
    });
    await expectRevert(
      bad.router.write.executeSpot(
        [
          {
            tokenIn: bad.addresses.asset,
            tokenOut: bad.addresses.weth,
            sleevePercentBps: 1_000,
            maxSlippageBps: 50,
            leverageBps: 10_000,
          },
        ],
        { account: bad.managerA.account! },
      ),
    );
  });

  it("trips the drawdown breaker at 2_000 bps and not at 1_999", async () => {
    const hold = await primed();
    await hold.router.write.executeSpot(
      [
        {
          tokenIn: hold.addresses.asset,
          tokenOut: hold.addresses.weth,
          sleevePercentBps: 2_000,
          maxSlippageBps: 50,
          leverageBps: 10_000,
        },
      ],
      { account: hold.managerA.account! },
    );
    // 20% WETH * price 0.0005 = 0.01% of original? Wait:
    // sleeve = 8000 cash + 2000 WETH. Price 5e14 => WETH value = 1e18.
    // nav = 8001e18, drawdown = 1999. Breaker stays open.
    await hold.oracle.write.setPrice([hold.addresses.weth, 5n * 10n ** 14n], {
      account: hold.owner.account!,
    });
    await hold.vault.write.refreshSleeve([hold.managerA.account!.address]);
    expect(await hold.registry.read.isActive([hold.managerA.account!.address])).toBe(
      true,
    );
    expect(
      await hold.vault.read.sleeveNav([hold.managerA.account!.address]),
    ).toBe(parseEther("8001"));

    const trip = await primed();
    await trip.router.write.executeSpot(
      [
        {
          tokenIn: trip.addresses.asset,
          tokenOut: trip.addresses.weth,
          sleevePercentBps: 2_000,
          maxSlippageBps: 50,
          leverageBps: 10_000,
        },
      ],
      { account: trip.managerA.account! },
    );
    // price 0 => WETH value 0, nav = 8000, drawdown = 2000, trip.
    await trip.oracle.write.setPrice([trip.addresses.weth, 0n], {
      account: trip.owner.account!,
    });
    await trip.vault.write.refreshSleeve([trip.managerA.account!.address]);
    expect(await trip.registry.read.isActive([trip.managerA.account!.address])).toBe(
      false,
    );
    expect(await trip.registry.read.statusOf([trip.managerA.account!.address])).toBe(
      Status.Paused,
    );
  });

  it("rejects leverage above 1x", async () => {
    const p = await primed();
    await expectRevert(
      p.router.write.executeSpot(
        [
          {
            tokenIn: p.addresses.asset,
            tokenOut: p.addresses.weth,
            sleevePercentBps: 1_000,
            maxSlippageBps: 50,
            leverageBps: 10_001,
          },
        ],
        { account: p.managerA.account! },
      ),
    );
  });
});
