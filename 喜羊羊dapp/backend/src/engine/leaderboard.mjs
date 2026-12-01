import { normAddr, getUTC8DateKey } from "../store.mjs";
import { buildNetworkSnapshot } from "./referralTree.mjs";
import { getGlobalEligibleLP } from "./lpEngine.mjs";

const OFFSET_UTC8 = 8 * 3600_000;
const DAY_MS = 86400_000;

export function maskAddress(addr) {
  if (!addr || addr.length < 10) return addr || "-";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`.toUpperCase().replace("0X", "0x");
}

function getPoolCfg(state) {
  const raw = state.config.leaderboard?.pool || {};
  const shares =
    Array.isArray(raw.rewardShares) && raw.rewardShares.length > 0
      ? raw.rewardShares.map((n) => Number(n)).filter((n) => n > 0)
      : [30, 20, 15, 7.5, 7.5, 4, 4, 4, 4, 4];
  return {
    enabled: raw.enabled !== false,
    period: raw.period === "WEEKLY" ? "WEEKLY" : "DAILY",
    distributeRatio: Math.max(0.05, Math.min(1, Number(raw.distributeRatio ?? 0.5))),
    minQualifyUSDT: Math.max(0, Number(raw.minQualifyUSDT ?? 2000)),
    rewardShares: shares,
  };
}

/**
 * 按 UTC+8 计算当前 8% 龙虎榜冲刺周期（DAILY 每日 24:00 / WEEKLY 每周日 24:00）
 */
export function getRankPeriodWindow(period = "DAILY", now = Date.now()) {
  const localMs = now + OFFSET_UTC8;
  const localDate = new Date(localMs);
  const startOfDayLocal = Math.floor(localMs / DAY_MS) * DAY_MS;

  if (period === "WEEKLY") {
    // 周一 00:00 到 下周一 00:00 (UTC+8)
    const dow = localDate.getUTCDay(); // 0=Sun, 1=Mon, ...
    const daysSinceMonday = (dow + 6) % 7;
    const startLocal = startOfDayLocal - daysSinceMonday * DAY_MS;
    const endLocal = startLocal + 7 * DAY_MS;
    const startAt = startLocal - OFFSET_UTC8;
    const endAt = endLocal - OFFSET_UTC8;
    return {
      period: "WEEKLY",
      periodKey: `W-${getUTC8DateKey(startAt)}`,
      periodLabel: "每周争霸 (周日 24:00 开奖)",
      tabLabel: "本周冲刺榜",
      startAt,
      endAt,
    };
  }

  const startAt = startOfDayLocal - OFFSET_UTC8;
  const endAt = startOfDayLocal + DAY_MS - OFFSET_UTC8;
  return {
    period: "DAILY",
    periodKey: `D-${getUTC8DateKey(now)}`,
    periodLabel: "每日冲刺 (24:00 开奖)",
    tabLabel: "今日冲刺榜",
    startAt,
    endAt,
  };
}

/**
 * 构建全网业绩龙虎榜（三维度切换：小区业绩主榜 / 当期冲刺榜 / LP 排行榜）
 * 同时输出 8% 荣耀冲榜奖池看板与前 N 名实时预计可领奖金
 */
export function buildLeaderboard(state, viewerAddress = null, now = Date.now()) {
  const cfg = state.config.leaderboard;
  const poolCfg = getPoolCfg(state);
  const win = getRankPeriodWindow(poolCfg.period, now);
  const excluded = new Set((cfg.excludedAddresses || []).map(normAddr));
  const limit = cfg.topLimit || 50;
  const viewer = viewerAddress ? normAddr(viewerAddress) : null;

  const { childrenMap, metrics } = buildNetworkSnapshot(state);

  const getProfileMeta = (addr) => {
    const u = state.users?.[addr];
    return {
      nickname: u?.nickname ? String(u.nickname) : "",
      avatar: u?.avatar ? String(u.avatar) : "",
    };
  };

  // 1. 小区业绩主榜
  const smallZoneAll = [];
  for (const [addr, m] of metrics.entries()) {
    if (excluded.has(addr)) continue;
    if (m.smallZoneUSDT <= 0 && m.totalTeamUSDT <= 0) continue;
    smallZoneAll.push({
      address: addr,
      maskedAddress: maskAddress(addr),
      ...getProfileMeta(addr),
      level: m.effectiveLevel,
      levelName: m.levelName,
      smallZoneUSDT: Math.round(m.smallZoneUSDT * 100) / 100,
      totalTeamUSDT: Math.round(m.totalTeamUSDT * 100) / 100,
      selfEffectiveUSDT: Math.round(m.selfEffectiveUSDT * 100) / 100,
      directCount: m.directCount,
    });
  }
  smallZoneAll.sort((a, b) => b.smallZoneUSDT - a.smallZoneUSDT || b.totalTeamUSDT - a.totalTeamUSDT);

  // 2. 当期冲刺榜（按当前配置周期 DAILY/WEEKLY 统计新增伞下有效算力）
  const periodOrderByUser = new Map();
  for (const ord of state.orders) {
    if (ord.status !== "ACTIVE" || ord.countsForTeam === false) continue;
    if (ord.createdAt >= win.startAt && ord.createdAt <= now + 60_000) {
      periodOrderByUser.set(ord.user, (periodOrderByUser.get(ord.user) || 0) + ord.principalUSDT);
    }
  }

  const periodSubtreeCache = new Map();
  const getPeriodSubtree = (addr, visiting = new Set()) => {
    if (periodSubtreeCache.has(addr)) return periodSubtreeCache.get(addr);
    if (visiting.has(addr)) return 0;
    visiting.add(addr);
    let sum = periodOrderByUser.get(addr) || 0;
    for (const k of childrenMap.get(addr) || []) {
      sum += getPeriodSubtree(k, visiting);
    }
    visiting.delete(addr);
    periodSubtreeCache.set(addr, sum);
    return sum;
  };

  const todaySprintAll = [];
  for (const [addr, m] of metrics.entries()) {
    if (excluded.has(addr)) continue;
    const kids = childrenMap.get(addr) || [];
    const periodTeamNew = kids.reduce((s, k) => s + getPeriodSubtree(k), 0);
    if (periodTeamNew <= 0) continue;
    todaySprintAll.push({
      address: addr,
      maskedAddress: maskAddress(addr),
      ...getProfileMeta(addr),
      level: m.effectiveLevel,
      levelName: m.levelName,
      todayNewUSDT: Math.round(periodTeamNew * 100) / 100,
      smallZoneUSDT: Math.round(m.smallZoneUSDT * 100) / 100,
    });
  }
  todaySprintAll.sort((a, b) => b.todayNewUSDT - a.todayNewUSDT || b.smallZoneUSDT - a.smallZoneUSDT);

  // 为当期冲刺榜计算 8% 荣耀奖池实时预计可领奖金
  const poolTotalUSDT = Math.round(Number(state.pools.teamPoolUSDT || 0) * 100) / 100;
  const distributeUSDT = Math.round(poolTotalUSDT * poolCfg.distributeRatio * 100) / 100;
  const maxWinners = poolCfg.rewardShares.length;

  const sprintWithRewards = todaySprintAll.map((it, idx) => {
    const rank = idx + 1;
    const sharePct = rank <= maxWinners ? poolCfg.rewardShares[idx] : 0;
    const qualified = poolCfg.enabled && rank <= maxWinners && it.todayNewUSDT >= poolCfg.minQualifyUSDT;
    const estRewardUSDT = qualified ? Math.round((distributeUSDT * sharePct) / 100 * 100) / 100 : 0;
    return {
      rank,
      ...it,
      rewardPct: sharePct,
      qualified,
      estRewardUSDT,
    };
  });

  // 3. LP 排行榜
  const { totalEligibleLP, holders } = getGlobalEligibleLP(state, now);
  const lpBoardAll = holders
    .filter((h) => !excluded.has(h.address))
    .map((h) => {
      const m = metrics.get(h.address);
      const sharePct = totalEligibleLP > 0 ? (h.eligibleLP / totalEligibleLP) * 100 : 0;
      const estDailyUSDT =
        totalEligibleLP > 0
          ? state.pools.lpDividendPoolUSDT *
            state.config.lp.dailyDistributeRatio *
            (1 - state.config.lp.directReferralRatio) *
            (h.eligibleLP / totalEligibleLP)
          : 0;
      return {
        address: h.address,
        maskedAddress: maskAddress(h.address),
        ...getProfileMeta(h.address),
        level: m ? m.effectiveLevel : 0,
        levelName: m ? m.levelName : "V0",
        eligibleLP: Math.round(h.eligibleLP * 100) / 100,
        sharePct: Math.round(sharePct * 100) / 100,
        estDailyUSDT: Math.round(estDailyUSDT * 100) / 100,
      };
    })
    .sort((a, b) => b.eligibleLP - a.eligibleLP);

  const findMyRank = (list, key) => {
    if (!viewer) return null;
    const idx = list.findIndex((x) => x.address === viewer);
    if (idx === -1) {
      const last = list[list.length - 1];
      return {
        rank: null,
        value: 0,
        gapToNext: last ? last[key] : 0,
      };
    }
    const prev = idx > 0 ? list[idx - 1] : null;
    return {
      rank: idx + 1,
      value: list[idx][key],
      gapToNext: prev ? Math.max(0, Math.round((prev[key] - list[idx][key]) * 100) / 100) : 0,
      estRewardUSDT: list[idx].estRewardUSDT || 0,
    };
  };

  // 计算距入围前 N 名领奖门槛的差额
  let cutoffAwardUSDT = poolCfg.minQualifyUSDT;
  if (sprintWithRewards.length >= maxWinners) {
    cutoffAwardUSDT = Math.max(poolCfg.minQualifyUSDT, sprintWithRewards[maxWinners - 1].todayNewUSDT);
  }
  const meSprint = findMyRank(sprintWithRewards, "todayNewUSDT");
  if (meSprint) {
    meSprint.inAwardZone = Boolean(meSprint.rank && meSprint.rank <= maxWinners && meSprint.value >= poolCfg.minQualifyUSDT);
    meSprint.gapToAward = meSprint.inAwardZone
      ? 0
      : Math.max(0, Math.round((cutoffAwardUSDT - (meSprint.value || 0)) * 100) / 100);
  }

  return {
    enabled: cfg.enabled,
    rankPool: {
      enabled: poolCfg.enabled,
      period: win.period,
      periodKey: win.periodKey,
      periodLabel: win.periodLabel,
      tabLabel: win.tabLabel,
      startAt: win.startAt,
      endAt: win.endAt,
      poolTotalUSDT,
      distributeRatio: poolCfg.distributeRatio,
      distributeUSDT,
      rolloverUSDT: Math.round(Math.max(0, poolTotalUSDT - distributeUSDT) * 100) / 100,
      minQualifyUSDT: poolCfg.minQualifyUSDT,
      winnerCount: maxWinners,
      rewardShares: poolCfg.rewardShares,
      lastSettlement: (state.rankRewardHistory || [])[0] || null,
    },
    smallZone: {
      items: smallZoneAll.slice(0, limit).map((x, i) => ({ rank: i + 1, ...x })),
      me: findMyRank(smallZoneAll, "smallZoneUSDT"),
    },
    todaySprint: {
      items: sprintWithRewards.slice(0, limit),
      me: meSprint,
    },
    lpGuardians: {
      items: lpBoardAll.slice(0, limit).map((x, i) => ({ rank: i + 1, ...x })),
      me: findMyRank(lpBoardAll, "eligibleLP"),
    },
  };
}

/**
 * 结算一期「8% 荣耀冲榜奖池」，生成 TOP N 获奖明细单供后台审核发放，未达标名额自动滚存保留在奖池内
 */
export function runRankPoolSettlement(state, { now = Date.now() } = {}) {
  const lb = buildLeaderboard(state, null, now);
  const rp = lb.rankPool;
  const winners = lb.todaySprint.items
    .filter((it) => it.qualified && it.estRewardUSDT > 0)
    .map((it) => ({
      rank: it.rank,
      address: it.address,
      maskedAddress: it.maskedAddress,
      nickname: it.nickname || "",
      levelName: it.levelName,
      periodNewUSDT: it.todayNewUSDT,
      rewardPct: it.rewardPct,
      rewardUSDT: it.estRewardUSDT,
    }));

  const totalAwardedUSDT = Math.round(winners.reduce((s, w) => s + w.rewardUSDT, 0) * 100) / 100;
  const poolBefore = Number(state.pools.teamPoolUSDT || 0);
  const poolAfter = Math.round(Math.max(0, poolBefore - totalAwardedUSDT) * 100) / 100;
  state.pools.teamPoolUSDT = poolAfter;

  const record = {
    batchId: `RANK-${Date.now()}`,
    period: rp.period,
    periodKey: rp.periodKey,
    settledAt: now,
    poolBeforeUSDT: Math.round(poolBefore * 100) / 100,
    plannedDistributeUSDT: rp.distributeUSDT,
    totalAwardedUSDT,
    rolledOverUSDT: poolAfter,
    winnerCount: winners.length,
    winners,
  };

  if (!Array.isArray(state.rankRewardHistory)) state.rankRewardHistory = [];
  state.rankRewardHistory.unshift(record);
  if (state.rankRewardHistory.length > 30) state.rankRewardHistory.length = 30;
  state.lastAutoRankPeriodKey = rp.periodKey;

  state.settlementLogs.unshift({
    type: "RANK_POOL_8PCT_SETTLE",
    timestamp: now,
    poolBefore: record.poolBeforeUSDT,
    distributedUSDT: totalAwardedUSDT,
    rolledOverUSDT: poolAfter,
    note: `8% 荣耀冲榜奖池 (${rp.periodKey}) 开奖归档：${winners.length} 名获奖，共核定 $${totalAwardedUSDT.toLocaleString()} USDT`,
  });
  if (state.settlementLogs.length > 100) state.settlementLogs.length = 100;

  return record;
}
