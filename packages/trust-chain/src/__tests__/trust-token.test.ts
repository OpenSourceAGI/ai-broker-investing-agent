import { describe, expect, it } from "vitest";
import {
  clients,
  contractAt,
  deploy,
  deployProtocol,
  expectRevert,
  parseEther,
} from "./helpers.js";

describe("TRUSTToken", () => {
  it("mints the documented 60% launch split and leaves a 40% emission cap", async () => {
    const { wallets } = await clients();
    const owner = wallets[0]!;
    const ecosystem = wallets[1]!.account!.address;
    const treasury = wallets[2]!.account!.address;
    const team = wallets[3]!.account!.address;
    const tokenAddr = await deploy(owner, "TRUSTToken", [
      ecosystem,
      treasury,
      team,
    ]);
    const trust = await contractAt("TRUSTToken", tokenAddr);

    const max = (await trust.read.MAX_SUPPLY()) as bigint;
    const supply = (await trust.read.totalSupply()) as bigint;
    const eco = (await trust.read.balanceOf([ecosystem])) as bigint;
    const tre = (await trust.read.balanceOf([treasury])) as bigint;
    const teamBal = (await trust.read.balanceOf([team])) as bigint;
    const emissionCap = (await trust.read.EMISSION_CAP()) as bigint;

    expect(max).toBe(parseEther("1000000000"));
    expect(eco).toBe((max * 30n) / 100n);
    expect(tre).toBe((max * 20n) / 100n);
    expect(teamBal).toBe((max * 10n) / 100n);
    expect(supply).toBe((max * 60n) / 100n);
    expect(emissionCap).toBe((max * 40n) / 100n);
    expect(supply + emissionCap).toBe(max);
  });

  it("rejects emission past the 40% cap", async () => {
    const p = await deployProtocol();
    const cap = (await p.trust.read.EMISSION_CAP()) as bigint;
    await p.trust.write.addMinter([p.owner.account!.address], {
      account: p.owner.account!,
    });
    await expectRevert(
      p.trust.write.mintManagerReward(
        [p.managerA.account!.address, cap + 1n],
        { account: p.owner.account! },
      ),
    );
    await p.trust.write.mintManagerReward(
      [p.managerA.account!.address, cap],
      { account: p.owner.account! },
    );
    expect(await p.trust.read.totalSupply()).toBe(await p.trust.read.MAX_SUPPLY());
  });

  it("pause blocks transfers", async () => {
    const p = await deployProtocol();
    await p.trust.write.pause({ account: p.owner.account! });
    await expectRevert(
      p.trust.write.transfer([p.userA.account!.address, 1n], {
        account: p.ecosystem.account!,
      }),
    );
  });
});
