const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("==================================================");
  console.log("SuperX AI · 喜羊羊 BSC 业务合约一键部署");
  console.log("部署钱包:", deployer.address);
  console.log("网络:", hre.network.name);
  console.log("==================================================");

  const rewardToken = process.env.REWARD_TOKEN_ADDRESS;
  const router = process.env.PANCAKE_ROUTER_ADDRESS || "0x10ED43C718714eb63d5aA57B78B54704E256024E";
  const usdt = process.env.USDT_ADDRESS || "0x55d398326f99059fF775485246999027B3197955";
  const rootAccount = process.env.ROOT_ACCOUNT || deployer.address;
  const treasuryWallet = process.env.TREASURY_WALLET || deployer.address;
  const teamPoolWallet = process.env.TEAM_POOL_WALLET || deployer.address;
  const referralFallbackWallet = process.env.REFERRAL_FALLBACK_WALLET || teamPoolWallet;
  const rewardMineWallet = process.env.REWARD_MINE_WALLET || "";
  const backendSigner = process.env.BACKEND_SIGNER_ADDRESS || deployer.address;

  if (!rewardToken) {
    throw new Error("请在 .env 中配置蝴蝶发射成功后的 REWARD_TOKEN_ADDRESS（喜羊羊代币合约地址）！");
  }

  // 1. 部署 SuperXRewardVault
  const Vault = await hre.ethers.getContractFactory("SuperXRewardVault");
  const vault = await Vault.deploy(usdt, rewardToken, router, backendSigner);
  await vault.waitForDeployment();
  const vaultAddr = await vault.getAddress();
  console.log("[1/3] SuperXRewardVault 已部署:", vaultAddr);

  // 2. 部署 SuperXComputeProtocol
  const Protocol = await hre.ethers.getContractFactory("SuperXComputeProtocol");
  const protocol = await Protocol.deploy(
    usdt,
    rewardToken,
    router,
    vaultAddr,
    rootAccount,
    treasuryWallet,
    teamPoolWallet,
    referralFallbackWallet,
    backendSigner
  );
  await protocol.waitForDeployment();
  const protocolAddr = await protocol.getAddress();
  console.log("[2/3] SuperXComputeProtocol 已部署:", protocolAddr);

  // 3. 部署 SuperXLPRouter（自动查询 PancakeSwap V2 喜羊羊/WBNB Pair）
  const LPRouter = await hre.ethers.getContractFactory("SuperXLPRouter");
  const lpRouter = await LPRouter.deploy(rewardToken, router, protocolAddr);
  await lpRouter.waitForDeployment();
  const lpRouterAddr = await lpRouter.getAddress();
  console.log("[3/3] SuperXLPRouter 已部署:", lpRouterAddr);

  // 4. 绑定合约间授权关系
  await (await vault.setComputeProtocol(protocolAddr)).wait();
  await (await protocol.setLPRouter(lpRouterAddr)).wait();
  if (rewardMineWallet) {
    await (await vault.setRewardMineWallet(rewardMineWallet)).wait();
    console.log("已绑定自有喜羊羊矿池钱包:", rewardMineWallet);
    console.log("【重要】请使用该矿池钱包向金库合约", vaultAddr, "执行一次喜羊羊 approve 授权！");
  }
  console.log("合约联动授权配置完成！");

  const lpPair = await lpRouter.lpPair();
  console.log("\n================= 部署汇总（请填入后端 .env 与前端配置） =================");
  console.log(`REWARD_TOKEN_ADDRESS=${rewardToken}`);
  console.log(`LP_PAIR_ADDRESS=${lpPair}`);
  console.log(`VAULT_ADDRESS=${vaultAddr}`);
  console.log(`PROTOCOL_ADDRESS=${protocolAddr}`);
  console.log(`LP_ROUTER_ADDRESS=${lpRouterAddr}`);
  console.log("=========================================================================");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
