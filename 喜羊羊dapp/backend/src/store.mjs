import fs from "node:fs";
import path from "node:path";
import { cloneConfig } from "./config.mjs";

export function normAddr(addr) {
  return String(addr || "").trim().toLowerCase();
}

export function getUTC8DateKey(now = Date.now()) {
  const d = new Date(now + 8 * 3600_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ensureDailyDepositBucket(state, now = Date.now()) {
  if (!state.dailyDepositStats) state.dailyDepositStats = {};
  const key = getUTC8DateKey(now);
  if (!state.dailyDepositStats[key]) {
    state.dailyDepositStats[key] = {
      computeGlobalUSDT: 0,
      lpGlobalUSDT: 0,
      computeByUser: {},
      lpByUser: {},
    };
  }
  return { key, bucket: state.dailyDepositStats[key] };
}

export function createEmptyState(customConfig) {
  const config = cloneConfig(customConfig);
  const root = normAddr(config.contracts.rootAccount);
  return {
    config,
    nextOrderId: 1,
    nextClaimId: 1001,
    nextBatchId: 1,
    users: {
      [root]: {
        address: root,
        referrer: null,
        boundAt: Date.now() - 86400_000 * 30,
        pendingComputeUSDT: 0,      // 待领算力金本位余额（领币瞬间按薄饼实时价发等值喜羊羊）
        pendingLPUSDT: 0,           // 待领 LP 滚存分红与 10% LP 直推（直接发 USDT）
        claimedComputeUSDT: 0,
        claimedComputeTokens: 0,
        claimedLPUSDT: 0,
        instantReferralUSDT: 0,     // 入场 4% 已秒到钱包 USDT 累计
        totalStaticUSDT: 0,
        totalDynamicUSDT: 0,
        totalLPDividendUSDT: 0,
        totalLPReferralUSDT: 0,
        // 内部高级配置字段（对外公开界面不暴露配置入口）
        guaranteedLevel: 0,
        lpBonusWeight: 0,
        lpExempt24h: false,
      },
    },
    orders: [],
    lpLots: {}, // address -> [{ id, amount, receivedAt, source }]
    pools: {
      totalDepositedUSDT: 0,
      totalBuybackSpentUSDT: 0,
      totalBurnedTokens: 0,
      treasuryUSDT: 0,
      teamPoolUSDT: 0,
      lpDividendPoolUSDT: 0,
      referralDirectPaidUSDT: 0,
      referralOverflowUSDT: 0,
      tokenReserveBalance: 350_000_000,
    },
    claims: [],
    settlementLogs: [],
    dailyDepositStats: {},
    rankRewardHistory: [],
    lastAutoRankPeriodKey: "",
  };
}

/**
 * 构建带新加坡资方演示数据的开箱即用状态（部署真实主网时通过环境变量 RESET_EMPTY=1 初始化纯空库）
 */
export function createDemoSeedState() {
  const state = createEmptyState();
  const root = normAddr(state.config.contracts.rootAccount);
  const now = Date.now();
  const DAY = 86400_000;

  const ensureUser = (addr, ref, daysAgo = 15) => {
    const a = normAddr(addr);
    const r = normAddr(ref);
    if (!state.users[a]) {
      state.users[a] = {
        address: a,
        referrer: r,
        boundAt: now - daysAgo * DAY,
        pendingComputeUSDT: 0,
        pendingLPUSDT: 0,
        claimedComputeUSDT: 0,
        claimedComputeTokens: 0,
        claimedLPUSDT: 0,
        instantReferralUSDT: 0,
        totalStaticUSDT: 0,
        totalDynamicUSDT: 0,
        totalLPDividendUSDT: 0,
        totalLPReferralUSDT: 0,
        guaranteedLevel: 0,
        lpBonusWeight: 0,
        lpExempt24h: false,
      };
    }
    return state.users[a];
  };

  const seedOrder = (addr, amountUSDT, earnedUSDT, daysAgo, isToday = false) => {
    const a = normAddr(addr);
    const maxOut = amountUSDT * 3;
    const status = earnedUSDT >= maxOut ? "OUT" : "ACTIVE";
    const createdAt = isToday ? now - 3600_000 * 3 : now - daysAgo * DAY;
    state.orders.push({
      orderId: state.nextOrderId++,
      user: a,
      principalUSDT: amountUSDT,
      maxOutUSDT: maxOut,
      earnedUSDT: Math.min(earnedUSDT, maxOut),
      staticEarnedUSDT: Math.min(earnedUSDT * 0.55, maxOut),
      dynamicEarnedUSDT: Math.min(earnedUSDT * 0.45, maxOut),
      status,
      createdAt,
      lastReleasedAt: createdAt + Math.floor((now - createdAt) / DAY) * DAY,
      releaseCount: Math.floor((now - createdAt) / DAY),
      outMultiplier: 3,
      customDailyRate: null,
      countsForPromo: true,
      countsForTeam: true,
      source: "ONCHAIN",
    });

    state.pools.totalDepositedUSDT += amountUSDT;
    state.pools.totalBuybackSpentUSDT += amountUSDT * 0.6;
    state.pools.totalBurnedTokens += (amountUSDT * 0.6) / state.config.market.tokenPriceUSDT;
    state.pools.treasuryUSDT += amountUSDT * 0.2;
    state.pools.lpDividendPoolUSDT += amountUSDT * 0.08;
    state.pools.teamPoolUSDT += amountUSDT * 0.08;
    state.pools.referralDirectPaidUSDT += amountUSDT * 0.032;
    state.pools.referralOverflowUSDT += amountUSDT * 0.008;
  };

  const seedLP = (addr, amount, hoursAgo) => {
    const a = normAddr(addr);
    if (!state.lpLots[a]) state.lpLots[a] = [];
    state.lpLots[a].push({
      id: `lp-${state.nextBatchId++}`,
      amount,
      receivedAt: now - hoursAgo * 3600_000,
      source: "ONCHAIN_PAIR",
    });
  };

  // 构建 6 大新加坡/亚太超级节点团队（覆盖 V1~V6 完整龙虎榜层次）
  const demoUser = "0x7a9f000000000000000000000000000000009f2e";
  const leaders = [
    { addr: "0x91a800000000000000000000000000000000c801", self: 50000, legs: [1650000, 720000, 480000], lp: 1840, today: 68000 }, // V6
    { addr: "0x82b400000000000000000000000000000000d902", self: 30000, legs: [920000, 380000, 260000],  lp: 1290, today: 42000 }, // V5
    { addr: "0x63c900000000000000000000000000000000e703", self: 20000, legs: [510000, 180000, 125000],  lp: 980,  today: 31500 }, // V4
    { addr: "0x54d200000000000000000000000000000000f604", self: 15000, legs: [340000, 130000, 95000],   lp: 760,  today: 24000 }, // V4
    { addr: "0x45e100000000000000000000000000000000a505", self: 10000, legs: [185000, 62000, 44000],    lp: 540,  today: 18500 }, // V3
    { addr: demoUser,                                     self: 5000,  legs: [68000, 18500, 9500],      lp: 328,  today: 12000 }, // V2 (默认体验账号！)
    { addr: "0x36f700000000000000000000000000000000b406", self: 3000,  legs: [24000, 6800, 3200],       lp: 215,  today: 6400  }, // V1
    { addr: "0x27a300000000000000000000000000000000c307", self: 2000,  legs: [18000, 4200, 2100],       lp: 162,  today: 4800  }, // V1
  ];

  leaders.forEach((L, idx) => {
    const u = ensureUser(L.addr, root, 28 - idx);
    if (L.addr === demoUser) {
      seedOrder(L.addr, 2000, 3860, 22);
      seedOrder(L.addr, 3000, 2190, 9);
      u.pendingComputeUSDT = 342.8;
      u.pendingLPUSDT = 186.45;
      u.instantReferralUSDT = 1480;
      u.totalStaticUSDT = 1920;
      u.totalDynamicUSDT = 4130;
      u.totalLPDividendUSDT = 842.5;
      u.totalLPReferralUSDT = 194.2;
    } else {
      seedOrder(L.addr, L.self, L.self * 1.4, 18 - idx);
      u.pendingComputeUSDT = Number((L.self * 0.08).toFixed(2));
      u.pendingLPUSDT = Number((L.lp * 0.35).toFixed(2));
      u.instantReferralUSDT = Number((L.legs.reduce((a, b) => a + b, 0) * 0.012).toFixed(2));
    }
    seedLP(L.addr, L.lp, 72);

    L.legs.forEach((legAmt, legIdx) => {
      const child = `0x${(idx + 1).toString(16).padStart(2, "0")}${(legIdx + 1).toString(16).padStart(2, "0")}0000000000000000000000000000000000${(idx * 10 + legIdx).toString(16).padStart(2, "0")}`;
      ensureUser(child, L.addr, 12);
      if (legIdx === 0 && L.today > 0) {
        seedOrder(child, legAmt - L.today, (legAmt - L.today) * 0.35, 11);
        seedOrder(child, L.today, 0, 0, true);
      } else {
        seedOrder(child, legAmt, legAmt * 0.25, 10);
      }
      seedLP(child, Math.max(25, Math.round(L.lp * 0.14)), 48);
    });
  });

  // 给 LP 滚存池保留一个清晰健康的当前滚存水位
  state.pools.lpDividendPoolUSDT = 148620.5;
  state.settlementLogs.push({
    type: "LP_DAILY_ROLLOVER",
    timestamp: now - 3600_000 * 8,
    poolBefore: 297241.0,
    distributedUSDT: 148620.5,
    rolledOverUSDT: 148620.5,
    eligibleLPCount: 28,
    note: "每日 UTC+8 00:00 50% 滚存分红结算完成",
  });

  return state;
}

export class StateStore {
  constructor(filePath, { seedDemo = true } = {}) {
    this.filePath = filePath;
    this.seedDemo = seedDemo;
    this.state = this._load();
  }

  _load() {
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (!parsed.dailyDepositStats) parsed.dailyDepositStats = {};
        if (!Array.isArray(parsed.rankRewardHistory)) parsed.rankRewardHistory = [];
        if (parsed.lastAutoRankPeriodKey === undefined) parsed.lastAutoRankPeriodKey = "";
        if (parsed.config?.leaderboard && !parsed.config.leaderboard.pool) {
          parsed.config.leaderboard.pool = {
            enabled: true,
            period: "DAILY",
            distributeRatio: 0.5,
            minQualifyUSDT: 2000,
            rewardShares: [30, 20, 15, 7.5, 7.5, 4, 4, 4, 4, 4],
          };
        }
        if (parsed.config?.compute) {
          if (parsed.config.compute.dailyGlobalDepositLimitUSDT === undefined) {
            parsed.config.compute.dailyGlobalDepositLimitUSDT = 0;
          }
          if (parsed.config.compute.dailyUserDepositLimitUSDT === undefined) {
            parsed.config.compute.dailyUserDepositLimitUSDT = 0;
          }
        }
        if (parsed.config?.lp) {
          if (parsed.config.lp.minDepositUSDT === undefined) {
            parsed.config.lp.minDepositUSDT = 200;
          }
          if (parsed.config.lp.dailyGlobalDepositLimitUSDT === undefined) {
            parsed.config.lp.dailyGlobalDepositLimitUSDT = 0;
          }
          if (parsed.config.lp.dailyUserDepositLimitUSDT === undefined) {
            parsed.config.lp.dailyUserDepositLimitUSDT = 0;
          }
        }
        return parsed;
      } catch {
        // 文件损坏时重建
      }
    }
    const fresh = this.seedDemo ? createDemoSeedState() : createEmptyState();
    this.save(fresh);
    return fresh;
  }

  save(stateOverride) {
    if (stateOverride) this.state = stateOverride;
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), "utf8");
    fs.renameSync(tmp, this.filePath);
  }
}
