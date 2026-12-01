import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let ethersLib = null;
try {
  ethersLib = require("ethers");
} catch {
  try {
    ethersLib = require(path.resolve(__dirname, "../../../../node_modules/ethers"));
  } catch {
    ethersLib = null;
  }
}

const DEAD_ADDR = "0x000000000000000000000000000000000000dEaD";
const PANCAKE_ROUTER_MAINNET = "0x10ED43C718714eb63d5aA57B78B54704E256024E";

const ERC20_ABI = ["function balanceOf(address owner) view returns (uint256)"];
const VAULT_ABI = ["function rewardTokenReserve() view returns (uint256)"];
const ROUTER_ABI = [
  "function WETH() view returns (address)",
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
];

function isAddr(a) {
  return typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a.trim());
}

/**
 * 定时从 BSC 链上同步真实只读数据：
 * 1. PancakeSwap V2 喜羊羊实时币价与 BNB 实时价格
 * 2. 黑洞地址 0x...dEaD 真实喜羊羊销毁总量
 * 3. SuperXRewardVault.rewardTokenReserve() 真实矿池可发余量（含自有矿池钱包 approve 剩余额度）
 *
 * 注：不干涉代币合约自身的 10 BNB 自动拉盘逻辑。
 */
export async function syncOnChainMetrics(state) {
  if (!ethersLib) return { synced: false, reason: "NO_ETHERS" };
  const c = state.config.contracts || {};
  const rpcUrl = process.env.BSC_RPC_URL || c.rpcUrl;
  if (!rpcUrl || !isAddr(c.rewardTokenAddress)) {
    return { synced: false, reason: "CONTRACT_NOT_CONFIGURED" };
  }

  const provider = new ethersLib.JsonRpcProvider(rpcUrl);
  let changed = false;

  // 1. 黑洞真实销毁总量
  try {
    const token = new ethersLib.Contract(c.rewardTokenAddress, ERC20_ABI, provider);
    const deadWei = await token.balanceOf(DEAD_ADDR);
    const deadTokens = Math.round(Number(ethersLib.formatUnits(deadWei, 18)));
    if (Number.isFinite(deadTokens) && deadTokens >= 0) {
      state.config.market.totalDeadBurnedTokens = deadTokens;
      changed = true;
    }
  } catch {
    // 忽略单次 RPC 抖动
  }

  // 2. PancakeSwap V2 实时币价（1 BNB -> USDT，1000 喜羊羊 -> WBNB -> USDT）
  if (isAddr(c.usdtAddress)) {
    try {
      const router = new ethersLib.Contract(PANCAKE_ROUTER_MAINNET, ROUTER_ABI, provider);
      const wbnb = await router.WETH();
      const bnbAmounts = await router.getAmountsOut(ethersLib.parseUnits("1", 18), [wbnb, c.usdtAddress]);
      const bnbPrice = Number(ethersLib.formatUnits(bnbAmounts[1], 18));
      if (bnbPrice > 0 && Number.isFinite(bnbPrice)) {
        state.config.market.bnbPriceUSDT = Math.round(bnbPrice * 100) / 100;
        changed = true;
      }

      const tokenAmounts = await router.getAmountsOut(ethersLib.parseUnits("1000", 18), [
        c.rewardTokenAddress,
        wbnb,
        c.usdtAddress,
      ]);
      const pricePer1000 = Number(ethersLib.formatUnits(tokenAmounts[2], 18));
      if (pricePer1000 > 0 && Number.isFinite(pricePer1000)) {
        state.config.market.tokenPriceUSDT = Math.round((pricePer1000 / 1000) * 1e6) / 1e6;
        changed = true;
      }
    } catch {
      // 尚未加池或 RPC 瞬时异常时保留现有参考价
    }
  }

  // 3. 金库实时可发矿池额度（自动兼容方式 B 自有矿池钱包 approve 剩余额度）
  if (isAddr(c.vaultAddress)) {
    try {
      const vault = new ethersLib.Contract(c.vaultAddress, VAULT_ABI, provider);
      const reserveWei = await vault.rewardTokenReserve();
      const reserveTokens = Math.round(Number(ethersLib.formatUnits(reserveWei, 18)));
      if (Number.isFinite(reserveTokens) && reserveTokens >= 0) {
        state.pools.tokenReserveBalance = reserveTokens;
        changed = true;
      }
    } catch {
      // 忽略单次 RPC 抖动
    }
  }

  return { synced: changed };
}
