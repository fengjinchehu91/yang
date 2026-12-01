import { normAddr } from "../store.mjs";
import { ensureUserRecord } from "./referralTree.mjs";

const EPS = 1e-8;
const round6 = (v) => Math.round(v * 1e6) / 1e6;

/**
 * 非托管「钱包自持 LP」引擎：
 *  1. 监听官方 PancakeSwap V2 (喜羊羊/WBNB) Pair Transfer 事件记录每笔持仓批次
 *  2. 撤池/转出时优先扣减最新未满 24h 批次，再扣老批次（既保护老 LP 权益，又杜绝卡点套利）
 *  3. 每日 UTC+8 00:00 切分 LP 池余额的 50% 发放，剩余 50% 滚存至明日
 *  4. 个人应得 R USDT：90% 归本人 USDT，10% 归直推上级 USDT（无 200U 算力门槛、不占 3 倍出局额度）
 */

export function recordLPAdd(state, { user, amountLP, referrer = null, now = Date.now(), source = "ONCHAIN_PAIR" }) {
  if (amountLP <= 0) throw new Error("LP 数量必须大于 0");
  const addr = normAddr(user);
  ensureUserRecord(state, addr, referrer, now);
  if (!state.lpLots[addr]) state.lpLots[addr] = [];
  const lot = {
    id: `lp-${state.nextBatchId++}`,
    amount: round6(amountLP),
    receivedAt: now,
    source,
  };
  state.lpLots[addr].push(lot);
  return lot;
}

export function recordLPRemove(state, { user, amountLP }) {
  if (amountLP <= 0) throw new Error("赎回 LP 数量必须大于 0");
  const addr = normAddr(user);
  const lots = state.lpLots[addr] || [];
  let left = amountLP;

  // LIFO：优先扣减最新不满 24h 的批次，保护老持仓满 24h 资格
  for (let i = lots.length - 1; i >= 0 && left > EPS; i--) {
    const take = Math.min(lots[i].amount, left);
    lots[i].amount = round6(lots[i].amount - take);
    left = round6(left - take);
  }
  state.lpLots[addr] = lots.filter((l) => l.amount > EPS);
  return getUserLPSummary(state, addr);
}

/**
 * 查询某用户当前 LP 状态（总自持 LP / 已满 24h 有效 LP / 距离最近批次生效剩余秒数）
 */
export function getUserLPSummary(state, address, now = Date.now()) {
  const addr = normAddr(address);
  const excluded = new Set((state.config.lp.excludedAddresses || []).map(normAddr));
  const eligibleMs = state.config.lp.eligibleHours * 3600_000;
  const userObj = state.users[addr];
  const lots = state.lpLots[addr] || [];

  let totalSelfLP = 0;
  let eligibleSelfLP = 0;
  let nextUnlockAt = null;

  for (const lot of lots) {
    totalSelfLP = round6(totalSelfLP + lot.amount);
    const unlockAt = lot.receivedAt + eligibleMs;
    if (userObj?.lpExempt24h || now >= unlockAt) {
      eligibleSelfLP = round6(eligibleSelfLP + lot.amount);
    } else if (!nextUnlockAt || unlockAt < nextUnlockAt) {
      nextUnlockAt = unlockAt;
    }
  }

  const bonusWeight = userObj?.lpBonusWeight || 0;
  const effectiveLP = excluded.has(addr) ? 0 : round6(eligibleSelfLP + bonusWeight);

  return {
    address: addr,
    totalLP: round6(totalSelfLP + bonusWeight),
    eligibleLP: effectiveLP,
    pending24hLP: round6(Math.max(0, totalSelfLP - eligibleSelfLP)),
    nextUnlockAt,
    isExcluded: excluded.has(addr),
    lots: lots.map((l) => ({
      ...l,
      eligible: Boolean(userObj?.lpExempt24h || now >= l.receivedAt + eligibleMs),
      eligibleAt: l.receivedAt + eligibleMs,
    })),
  };
}

/**
 * 获取全网当前有效 LP 总量与各地址明细
 */
export function getGlobalEligibleLP(state, now = Date.now()) {
  const holders = [];
  let totalEligibleLP = 0;
  const allAddrs = new Set([...Object.keys(state.users), ...Object.keys(state.lpLots)]);

  for (const addr of allAddrs) {
    const summary = getUserLPSummary(state, addr, now);
    if (summary.eligibleLP > EPS) {
      holders.push(summary);
      totalEligibleLP = round6(totalEligibleLP + summary.eligibleLP);
    }
  }

  return { totalEligibleLP, holders };
}

/**
 * 每日 UTC+8 00:00 执行 LP 50% 滚存 USDT 分红
 */
export function runDailyLPRolloverSettlement(state, { now = Date.now() } = {}) {
  const poolBefore = state.pools.lpDividendPoolUSDT;
  if (poolBefore <= EPS) {
    return { distributedUSDT: 0, rolledOverUSDT: 0, eligibleHolders: 0 };
  }

  const { totalEligibleLP, holders } = getGlobalEligibleLP(state, now);
  if (totalEligibleLP <= EPS || holders.length === 0) {
    return { distributedUSDT: 0, rolledOverUSDT: poolBefore, eligibleHolders: 0 };
  }

  const ratio = state.config.lp.dailyDistributeRatio; // 默认 50%
  const refRatio = state.config.lp.directReferralRatio; // 默认 10%
  const root = normAddr(state.config.contracts.rootAccount);

  const distributable = round6(poolBefore * ratio);
  let actualDistributed = 0;
  let returnedToPool = 0;

  for (const h of holders) {
    const share = h.eligibleLP / totalEligibleLP;
    const grossUSDT = round6(distributable * share);
    if (grossUSDT <= EPS) continue;

    const selfUSDT = round6(grossUSDT * (1 - refRatio));
    const refUSDT = round6(grossUSDT - selfUSDT);

    const userObj = ensureUserRecord(state, h.address, null, now);
    userObj.pendingLPUSDT = round6(userObj.pendingLPUSDT + selfUSDT);
    userObj.totalLPDividendUSDT = round6(userObj.totalLPDividendUSDT + selfUSDT);
    actualDistributed = round6(actualDistributed + selfUSDT);

    // 10% 直推奖励：无 200U 算力门槛、不占 3 倍出局额度；若无有效推荐人（或为根地址）则回流 LP 滚存池
    const refAddr = userObj.referrer;
    if (refAddr && refAddr !== root && state.users[refAddr]) {
      const refObj = state.users[refAddr];
      refObj.pendingLPUSDT = round6(refObj.pendingLPUSDT + refUSDT);
      refObj.totalLPReferralUSDT = round6(refObj.totalLPReferralUSDT + refUSDT);
      actualDistributed = round6(actualDistributed + refUSDT);
    } else {
      returnedToPool = round6(returnedToPool + refUSDT);
    }
  }

  // 扣减本次实际发放额，剩余 50% + 无推荐人回流自动滚存至明日
  state.pools.lpDividendPoolUSDT = round6(Math.max(0, poolBefore - actualDistributed));

  const logEntry = {
    type: "LP_DAILY_ROLLOVER",
    timestamp: now,
    poolBefore,
    distributedUSDT: actualDistributed,
    rolledOverUSDT: state.pools.lpDividendPoolUSDT,
    returnedToPoolUSDT: returnedToPool,
    eligibleLPCount: holders.length,
    totalEligibleLP,
    note: `LP 每日 ${(ratio * 100).toFixed(0)}% 滚存分红完成（90% 本人 + 10% 无门槛直推）`,
  };
  state.settlementLogs.unshift(logEntry);
  if (state.settlementLogs.length > 100) state.settlementLogs.length = 100;

  return logEntry;
}
