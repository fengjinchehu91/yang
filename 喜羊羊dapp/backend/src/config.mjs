/**
 * SuperX AI · 喜羊羊 全局规则默认配置（常规 Web 管理端 /admin 支持全部实时热更新）
 */
export const DEFAULT_CONFIG = {
  brand: {
    sponsorName: "SuperX AI",
    tokenName: "喜羊羊",
    pairName: "喜羊羊 / BNB",
    defaultLang: "zh-CN",
  },
  contracts: {
    chainId: 56,
    rpcUrl: "https://bsc-dataseed.binance.org/",
    rewardTokenAddress: "",
    lpPairAddress: "",
    protocolAddress: "",
    vaultAddress: "",
    lpRouterAddress: "",
    usdtAddress: "0x55d398326f99059fF775485246999027B3197955",
    rootAccount: "0x274085d7053B4cC02D012D0179f035dde8693A92",
    treasuryWallet: "0x4B1e5860688a75F4adC872Eba53C06B2F38199C8",
    teamPoolWallet: "0x5c373b53b70E7978Ad82C801aC1D7320F4BA1d30",
    referralFallbackWallet: "0x4B1e5860688a75F4adC872Eba53C06B2F38199C8",
    rewardMineWallet: "0x94e5383c509c040Fa550e8cDF96bcEC2C95AF558",
  },
  market: {
    tokenPriceUSDT: 0.0684,
    priceChange24h: 18.62,
    bnbPriceUSDT: 612.5,
    butterflyBuybackPoolBNB: 8.42,
    butterflyBuybackTargetBNB: 10.0,
    totalDeadBurnedTokens: 48625000,
    lpDepthUSDT: 1842600,
  },
  compute: {
    minDepositUSDT: 200,
    promoUnlockUSDT: 200,
    minClaimUSDT: 1,
    dailyGlobalDepositLimitUSDT: 0, // 每日全网算力入金限额 (USDT)，0 表示不限
    dailyUserDepositLimitUSDT: 0,   // 单地址每日算力入金限额 (USDT)，0 表示不限
    outMultiplier: 3.0,
    dailyStaticRate: 0.01,        // 纯静态实拿 1.0% / 天（100 天回本，300 天整 3 倍出局）
    dynamicCapRatio: 0.30,        // 动态总池严格封顶 30%（相对每日 1% 产出基数）
    releaseIntervalHours: 24,     // 每笔订单满 24 小时滚动释放
    splitBps: {
      buybackBurn: 6000,          // 60% 买币黑洞销毁
      treasury: 2000,             // 20% 国库池
      lpPool: 800,                //  8% LP 滚存分红池
      teamPool: 800,              //  8% 团队分红沉淀
      referral: 400,              //  4% 直推 USDT 秒到账
    },
    levels: [
      { level: 1, name: "V1", minSmallZoneUSDT: 5000,    diffRate: 0.04, sameLevelPoolRate: 0.00 },
      { level: 2, name: "V2", minSmallZoneUSDT: 20000,   diffRate: 0.08, sameLevelPoolRate: 0.00 },
      { level: 3, name: "V3", minSmallZoneUSDT: 80000,   diffRate: 0.12, sameLevelPoolRate: 0.00 },
      { level: 4, name: "V4", minSmallZoneUSDT: 200000,  diffRate: 0.16, sameLevelPoolRate: 0.02 },
      { level: 5, name: "V5", minSmallZoneUSDT: 500000,  diffRate: 0.20, sameLevelPoolRate: 0.02 },
      { level: 6, name: "V6", minSmallZoneUSDT: 1000000, diffRate: 0.24, sameLevelPoolRate: 0.02 },
    ],
  },
  lp: {
    minDepositUSDT: 200,          // USDT 一键组 LP 最低起投门槛 (默认 200 USDT)
    eligibleHours: 24,            // 钱包自持 LP 连续满 24 小时生效
    dailyDistributeRatio: 0.50,   // 每日 00:00 发放 LP 池余额的 50%，余 50% 滚存明日
    settleHourUTC8: 0,            // 每日 UTC+8 00:00
    directReferralRatio: 0.10,    // 90% 本人 USDT + 10% 无门槛直推 USDT
    dailyGlobalDepositLimitUSDT: 0, // 每日全网 LP 入金限额 (USDT)，0 表示不限
    dailyUserDepositLimitUSDT: 0,   // 单地址每日 LP 入金限额 (USDT)，0 表示不限
    excludedAddresses: [
      "0x000000000000000000000000000000000000dead",
      "0x0000000000000000000000000000000000000000",
    ],
  },
  leaderboard: {
    enabled: true,
    topLimit: 50,
    excludedAddresses: [
      "0x274085d7053B4cC02D012D0179f035dde8693A92",
    ],
    // 8% 团队荣耀冲榜奖池配置（/admin 后台实时热调控）
    pool: {
      enabled: true,
      period: "DAILY",                // "DAILY" (每日 24:00 UTC+8) | "WEEKLY" (每周日 24:00 UTC+8)
      distributeRatio: 0.50,          // 每期瓜分当前 8% 奖池余额的比例（默认 50%，余 50% 自动滚存下期）
      minQualifyUSDT: 2000,           // 上榜瓜分最低当期新增业绩门槛（USDT，0 表示不设门槛）
      rewardShares: [30, 20, 15, 7.5, 7.5, 4, 4, 4, 4, 4], // 前 N 名梯度瓜分百分比，总和必须为 100
    },
  },
  links: {
    bscscan: "https://bscscan.com",
    pancakeswap: "https://pancakeswap.finance/swap",
    telegram: "https://t.me",
    twitter: "https://x.com",
    whitepaper: "#audit",
  },
};

export function cloneConfig(cfg = DEFAULT_CONFIG) {
  return JSON.parse(JSON.stringify(cfg));
}
