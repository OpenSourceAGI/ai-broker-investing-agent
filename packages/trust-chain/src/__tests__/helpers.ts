import hre from "hardhat";
import {
  type Address,
  type WalletClient,
  parseEther,
  getAddress,
} from "viem";

export const UNIT = 10n ** 18n;
export const PRICE_ONE = 10n ** 18n;

type Artifact = {
  abi: readonly unknown[];
  bytecode: `0x${string}`;
};

export async function artifact(name: string): Promise<Artifact> {
  const art = await hre.artifacts.readArtifact(name);
  return { abi: art.abi, bytecode: art.bytecode as `0x${string}` };
}

export async function clients() {
  const wallets = await hre.viem.getWalletClients();
  const publicClient = await hre.viem.getPublicClient();
  return { wallets, publicClient };
}

export async function deploy(
  wallet: WalletClient,
  name: string,
  args: unknown[] = [],
): Promise<Address> {
  const publicClient = await hre.viem.getPublicClient();
  const art = await artifact(name);
  const hash = await wallet.deployContract({
    abi: art.abi,
    bytecode: art.bytecode,
    args,
    account: wallet.account!,
    chain: wallet.chain,
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (!receipt.contractAddress) {
    throw new Error(`deploy ${name} failed`);
  }
  return getAddress(receipt.contractAddress);
}

export async function contractAt(name: string, address: Address) {
  return hre.viem.getContractAt(name, address);
}

export async function expectRevert(promise: Promise<unknown>) {
  await promise.then(
    () => {
      throw new Error("expected revert");
    },
    () => undefined,
  );
}

export type Protocol = Awaited<ReturnType<typeof deployProtocol>>;

export async function deployProtocol() {
  const { wallets, publicClient } = await clients();
  const owner = wallets[0]!;
  const ecosystem = wallets[1]!;
  const treasury = wallets[2]!;
  const team = wallets[3]!;
  const managerA = wallets[4]!;
  const managerB = wallets[5]!;
  const userA = wallets[6]!;
  const userB = wallets[7]!;

  const ownerAddr = owner.account!.address;
  const trustAddr = await deploy(owner, "TRUSTToken", [
    ecosystem.account!.address,
    treasury.account!.address,
    team.account!.address,
  ]);
  const assetAddr = await deploy(owner, "MockERC20", ["Mock USD", "mUSD"]);
  const wethAddr = await deploy(owner, "MockERC20", ["Mock WETH", "mWETH"]);
  const rogueAddr = await deploy(owner, "MockERC20", ["Rogue", "ROGUE"]);
  const oracleAddr = await deploy(owner, "MockOracle", [ownerAddr]);
  const venueAddr = await deploy(owner, "MockSpotVenue", [ownerAddr, oracleAddr]);
  const registryAddr = await deploy(owner, "ManagerRegistry", [
    trustAddr,
    ownerAddr,
    treasury.account!.address,
  ]);
  const allocatorAddr = await deploy(owner, "TrustAllocator", [registryAddr]);
  const guardAddr = await deploy(owner, "RiskGuard", [ownerAddr]);
  const vaultAddr = await deploy(owner, "TrustVault", [
    assetAddr,
    allocatorAddr,
    registryAddr,
    guardAddr,
    oracleAddr,
    ownerAddr,
  ]);
  const routerAddr = await deploy(owner, "OrderRouter", [
    registryAddr,
    guardAddr,
    vaultAddr,
  ]);

  const trust = await contractAt("TRUSTToken", trustAddr);
  const asset = await contractAt("MockERC20", assetAddr);
  const weth = await contractAt("MockERC20", wethAddr);
  const rogue = await contractAt("MockERC20", rogueAddr);
  const oracle = await contractAt("MockOracle", oracleAddr);
  const venue = await contractAt("MockSpotVenue", venueAddr);
  const registry = await contractAt("ManagerRegistry", registryAddr);
  const allocator = await contractAt("TrustAllocator", allocatorAddr);
  const guard = await contractAt("RiskGuard", guardAddr);
  const vault = await contractAt("TrustVault", vaultAddr);
  const router = await contractAt("OrderRouter", routerAddr);

  await oracle.write.setPrice([assetAddr, PRICE_ONE], { account: owner.account! });
  await oracle.write.setPrice([wethAddr, PRICE_ONE], { account: owner.account! });
  await oracle.write.setPrice([rogueAddr, PRICE_ONE], { account: owner.account! });

  await guard.write.setAllowedAsset([assetAddr, true], { account: owner.account! });
  await guard.write.setAllowedAsset([wethAddr, true], { account: owner.account! });

  await vault.write.setVenue([venueAddr], { account: owner.account! });
  await vault.write.setRouter([routerAddr], { account: owner.account! });
  await registry.write.setGuard([vaultAddr], { account: owner.account! });
  await allocator.write.setVault([vaultAddr], { account: owner.account! });

  const bond = parseEther("1000");
  await trust.write.transfer([managerA.account!.address, bond], {
    account: ecosystem.account!,
  });
  await trust.write.transfer([managerB.account!.address, bond], {
    account: ecosystem.account!,
  });
  await trust.write.approve([registryAddr, bond], { account: managerA.account! });
  await trust.write.approve([registryAddr, bond], { account: managerB.account! });
  await registry.write.register({ account: managerA.account! });
  await registry.write.register({ account: managerB.account! });

  const mintAmt = parseEther("1000000");
  await asset.write.mint([userA.account!.address, mintAmt]);
  await asset.write.mint([userB.account!.address, mintAmt]);
  await asset.write.approve([vaultAddr, mintAmt], { account: userA.account! });
  await asset.write.approve([vaultAddr, mintAmt], { account: userB.account! });

  // Venue inventory so swaps can pay out.
  await weth.write.mint([venueAddr, mintAmt]);
  await asset.write.mint([venueAddr, mintAmt]);
  await rogue.write.mint([venueAddr, mintAmt]);

  return {
    publicClient,
    owner,
    ecosystem,
    treasury,
    team,
    managerA,
    managerB,
    userA,
    userB,
    trust,
    asset,
    weth,
    rogue,
    oracle,
    venue,
    registry,
    allocator,
    guard,
    vault,
    router,
    addresses: {
      trust: trustAddr,
      asset: assetAddr,
      weth: wethAddr,
      rogue: rogueAddr,
      oracle: oracleAddr,
      venue: venueAddr,
      registry: registryAddr,
      allocator: allocatorAddr,
      guard: guardAddr,
      vault: vaultAddr,
      router: routerAddr,
    },
  };
}

export { parseEther };
