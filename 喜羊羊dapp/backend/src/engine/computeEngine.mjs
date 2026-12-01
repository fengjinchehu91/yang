import { normAddr, ensureDailyDepositBucket } from "../store.mjs";
import { assertUserBound, buildNetworkSnapshot, getUplineChain } from "./referralTree.mjs";

const EPS = 1e-8;

function round6(v) {
  return Math.round(v * 1e6) / 1e6;
}

/**
 * 获取某用户所有未出局订单（按创建时间从早到晚 FIFO 排序）
 */
export function getActiveOrdersFIFO(state, address) {
  const addr = normAddr(address);
  return state.orders
    .filter((o) => o.user === addr && o.status === "ACTIVE" && o.maxOutUSDT - o.earnedUSDT > EPS)
    .sort((a, b) => a.createdAt - b.createdAt || a.orderId - b.orderId);
}

/**
 * 计算用户当前总剩余 3 倍出局额度（USD）
 */
export function getUserRemainingCapUSDT(state, address) {
  return getActiveOrdersFIFO(state, address).reduce(
    (sum, o) => sum + Math.max(0, o.maxOutUSDT - o.earnedUSDT),
    0
  );
}

/**
 * 核心 FIFO 核销函数：向用户的未出局订单依次灌入收益，满 3 倍立即出局，返回 { credited, overflow }
 */
export function creditDynamicToUserFIFO(state, address, incomingUSDT, { addToPendingCompute = true } = {}) {
  const addr = normAddr(address);
  const activeOrders = getActiveOrdersFIFO(state, addr);
  let remainingToCredit = incomingUSDT;
  let credited = 0;

  for (const ord of activeOrders) {
    if (remainingToCredit <= EPS) break;
    const room = Math.max(0, ord.maxOutUSDT - ord.earnedUSDT);
    if (room <= EPS) {
      ord.status = "OUT";
      continue;
    }
    const take = Math.min(room, remainingToCredit);
    ord.earnedUSDT = round6(ord.earnedUSDT + take);
    ord.dynamicEarnedUSDT = round6((ord.dynamicEarnedUSDT || 0) + take);
    if (ord.maxOutUSDT - ord.earnedUSDT <= 1e-5) {
      ord.earnedUSDT = ord.maxOutUSDT;
      ord.status = "OUT";
    }
    credited = round6(credited + take);
    remainingToCredit = round6(remainingToCredit - take);
  }

  const u = state.users[addr];
  if (u && credited > 0) {
    if (addToPendingCompute) {
      u.pendingComputeUSDT = round6(u.pendingComputeUSDT + credited);
      u.totalDynamicUSDT = round6(u.totalDynamicUSDT + credited);
    } else {
      // 入场 4% 直推 USDT 秒到钱包，不进入算力 XYY 待领余额，但计入已秒到直推与 3x 额度消耗
      u.instantReferralUSDT = round6(u.instantReferralUSDT + credited);
    }
  }

  return {
    credited,
    overflow: Math.max(0, round6(incomingUSDT - credited)),
  };
}

/**
 * 1. 预演「算力入场 4% 直推 USDT 秒到账」分账路由（供 SuperXComputeProtocol.purchaseCompute 签发 EIP-712 路由）
 *    规则：
 *    - 推荐人必须有效在投 >= 200 U（有推广资格）且有剩余 3x 额度
 *    - 不达标或大单顶满 3x 溢出时，自动烧伤往上推给下一位合格上级
 *    - 全部溢出部分归项目方沉淀钱包
 */
export function previewInstantReferralSplit(state, buyerAddress, amountUSDT, referrerAddress = null) {
  const buyer = normAddr(buyerAddress);
  const root = normAddr(state.config.contracts.rootAccount);
  const referralBudget = round6((amountUSDT * state.config.compute.splitBps.referral) / 10000);
  const snapshot = buildNetworkSnapshot(state);

  // 构造临时向上链路（兼容首次下单尚未入库的用户）
  const upline = [];
  if (state.users[buyer]) {
    upline.push(...getUplineChain(state, buyer));
  } else {
    let firstRef = referrerAddress ? normAddr(referrerAddress) : root;
    if (!state.users[firstRef] || firstRef === buyer) firstRef = root;
    upline.push(firstRef, ...getUplineChain(state, firstRef));
  }

  let budgetLeft = referralBudget;
  const payouts = [];

  for (const ancestor of upline) {
    if (budgetLeft <= EPS) break;
    if (ancestor === root) continue; // 根地址本身溢归项目方沉淀钱包
    const m = snapshot.metrics.get(ancestor);
    if (!m || !m.hasPromoRight) continue; // < 200 U 或已出局 -> 烧伤往上推！

    const capLeft = getUserRemainingCapUSDT(state, ancestor);
    if (capLeft <= EPS) continue;

    const give = round6(Math.min(budgetLeft, capLeft));
    if (give > EPS) {
      payouts.push({ recipient: ancestor, amountUSDT: give });
      budgetLeft = round6(budgetLeft - give);
    }
  }

  return {
    referralBudgetUSDT: referralBudget,
    payouts,
    overflowUSDT: Math.max(0, round6(budgetLeft)),
  };
}

/**
 * 2. 记录一笔算力 USDT 入场订单（含 60/20/8/8/4 账本记录 + 4% 直推秒到账 FIFO 核销）
 */
export function recordComputeDeposit(state, { user, amountUSDT, referrer = null, now = Date.now() }) {
  const minDep = state.config.compute.minDepositUSDT;
  if (amountUSDT < minDep) {
    throw new Error(`最低起投金额为 ${minDep} USDT`);
  }

  const buyer = normAddr(user);
  const { bucket } = ensureDailyDepositBucket(state, now);
  const globalLimit = Number(state.config.compute.dailyGlobalDepositLimitUSDT || 0);
  const userLimit = Number(state.config.compute.dailyUserDepositLimitUSDT || 0);
  const usedGlobal = Number(bucket.computeGlobalUSDT || 0);
  const usedUser = Number(bucket.computeByUser[buyer] || 0);

  if (globalLimit > 0 && usedGlobal + amountUSDT > globalLimit + EPS) {
    const left = Math.max(0, Math.round((globalLimit - usedGlobal) * 100) / 100);
    throw new Error(`今日全网算力入金额度已达上限（剩余 $${left.toLocaleString()}），请明日 00:00 后再试`);
  }
  if (userLimit > 0 && usedUser + amountUSDT > userLimit + EPS) {
    const left = Math.max(0, Math.round((userLimit - usedUser) * 100) / 100);
    throw new Error(`您今日算力入金额度已达上限（剩余 $${left.toLocaleString()}），请明日 00:00 后再试`);
  }

  assertUserBound(state, buyer, referrer, now);
  bucket.computeGlobalUSDT = round6(usedGlobal + amountUSDT);
  bucket.computeByUser[buyer] = round6(usedUser + amountUSDT);

  // 先在下单前按当前快照计算 4% 直推秒到账与烧伤上推
  const refPlan = previewInstantReferralSplit(state, buyer, amountUSDT, referrer);

  const bps = state.config.compute.splitBps;
  const buybackUSDT = round6((amountUSDT * bps.buybackBurn) / 10000);
  const lpPoolUSDT = round6((amountUSDT * bps.lpPool) / 10000);
  const teamPoolUSDT = round6((amountUSDT * bps.teamPool) / 10000);
  const referralUSDT = round6((amountUSDT * bps.referral) / 10000);
  const treasuryUSDT = round6(amountUSDT - buybackUSDT - lpPoolUSDT - teamPoolUSDT - referralUSDT);

  const tokensBurned = round6(buybackUSDT / state.config.market.tokenPriceUSDT);

  // 执行 4% 秒到账对上级的 FIFO 3x 额度核销
  for (const p of refPlan.payouts) {
    creditDynamicToUserFIFO(state, p.recipient, p.amountUSDT, { addToPendingCompute: false });
  }

  // 创建独立 3 倍出局订单
  const order = {
    orderId: state.nextOrderId++,
    user: buyer,
    principalUSDT: amountUSDT,
    maxOutUSDT: round6(amountUSDT * state.config.compute.outMultiplier),
    earnedUSDT: 0,
    staticEarnedUSDT: 0,
    dynamicEarnedUSDT: 0,
    status: "ACTIVE",
    createdAt: now,
    lastReleasedAt: now,
    releaseCount: 0,
    outMultiplier: state.config.compute.outMultiplier,
    customDailyRate: null,
    countsForPromo: true,
    countsForTeam: true,
    source: "ONCHAIN",
  };
  state.orders.push(order);

  // 更新全局资金池统计
  state.pools.totalDepositedUSDT = round6(state.pools.totalDepositedUSDT + amountUSDT);
  state.pools.totalBuybackSpentUSDT = round6(state.pools.totalBuybackSpentUSDT + buybackUSDT);
  state.pools.totalBurnedTokens = round6(state.pools.totalBurnedTokens + tokensBurned);
  state.pools.treasuryUSDT = round6(state.pools.treasuryUSDT + treasuryUSDT);
  state.pools.lpDividendPoolUSDT = round6(state.pools.lpDividendPoolUSDT + lpPoolUSDT);
  state.pools.teamPoolUSDT = round6(state.pools.teamPoolUSDT + teamPoolUSDT);
  state.pools.referralDirectPaidUSDT = round6(
    state.pools.referralDirectPaidUSDT + (referralUSDT - refPlan.overflowUSDT)
  );
  state.pools.referralOverflowUSDT = round6(state.pools.referralOverflowUSDT + refPlan.overflowUSDT);
  state.config.market.totalDeadBurnedTokens = round6(
    state.config.market.totalDeadBurnedTokens + tokensBurned
  );

  return {
    order,
    split: { buybackUSDT, tokensBurned, treasuryUSDT, lpPoolUSDT, teamPoolUSDT, referralUSDT },
    instantReferral: refPlan,
  };
}

function distributeDynamicForGross(state, ordUser, grossRelease, { levelByNum, dynamicCapRatio, root }) {
  if (grossRelease <= EPS || dynamicCapRatio <= 0) return 0;
  const snapshot = buildNetworkSnapshot(state);
  const upline = getUplineChain(state, ordUser);
  const maxDynamicBudget = round6(grossRelease * dynamicCapRatio);

  let highestDiffRateTaken = 0;
  const firstHitByLevel = new Map();
  const sameLevelPeers = { 4: [], 5: [], 6: [] };
  const diffAwards = [];

  for (const ancestor of upline) {
    if (ancestor === root) continue;
    const m = snapshot.metrics.get(ancestor);
    if (!m || !m.hasPromoRight) continue;
    if (m.effectiveLevel <= 0) continue;

    const lvCfg = levelByNum.get(m.effectiveLevel);
    if (!lvCfg) continue;

    if (lvCfg.diffRate > highestDiffRateTaken) {
      const deltaRate = round6(lvCfg.diffRate - highestDiffRateTaken);
      diffAwards.push({ addr: ancestor, rate: deltaRate, level: m.effectiveLevel });
      highestDiffRateTaken = lvCfg.diffRate;
      if (!firstHitByLevel.has(m.effectiveLevel)) {
        firstHitByLevel.set(m.effectiveLevel, ancestor);
      }
    } else if (
      lvCfg.sameLevelPoolRate > 0 &&
      firstHitByLevel.has(m.effectiveLevel) &&
      lvCfg.diffRate === highestDiffRateTaken
    ) {
      sameLevelPeers[m.effectiveLevel].push(ancestor);
    }
  }

  let dynamicSpent = 0;

  for (const item of diffAwards) {
    if (dynamicSpent >= maxDynamicBudget - EPS) break;
    const rawAmt = round6(Math.min(grossRelease * item.rate, maxDynamicBudget - dynamicSpent));
    if (rawAmt <= EPS) continue;
    const { credited } = creditDynamicToUserFIFO(state, item.addr, rawAmt, { addToPendingCompute: true });
    dynamicSpent = round6(dynamicSpent + credited);
  }

  for (const lvNum of [4, 5, 6]) {
    const peers = sameLevelPeers[lvNum];
    if (!peers || peers.length === 0) continue;
    const lvCfg = levelByNum.get(lvNum);
    const tierPoolBudget = round6(
      Math.min(grossRelease * lvCfg.sameLevelPoolRate, maxDynamicBudget - dynamicSpent)
    );
    if (tierPoolBudget <= EPS) continue;

    const perPeer = round6(tierPoolBudget / peers.length);
    for (const peerAddr of peers) {
      if (dynamicSpent >= maxDynamicBudget - EPS) break;
      const give = round6(Math.min(perPeer, maxDynamicBudget - dynamicSpent));
      const { credited } = creditDynamicToUserFIFO(state, peerAddr, give, { addToPendingCompute: true });
      dynamicSpent = round6(dynamicSpent + credited);
    }
  }

  return dynamicSpent;
}

/**
 * 3. 按秒实时线性释放引擎（实时跳动收益：每秒推进 1%/86400 消耗 3x 额度，内扣 30% 给动态池，本人静态实拿 70% = 2.1 倍）
 */
export function accrueComputeRealtime(state, { now = Date.now(), minElapsedMs = 1000 } = {}) {
  const levels = state.config.compute.levels;
  const levelByNum = new Map(levels.map((l) => [l.level, l]));
  const dynamicCapRatio = state.config.compute.dynamicCapRatio;
  const root = normAddr(state.config.contracts.rootAccount);
  const DAY_MS = 86400_000;

  let ordersAccrued = 0;
  let totalStaticReleasedUSDT = 0;
  let totalDynamicReleasedUSDT = 0;

  for (const ord of state.orders) {
    if (ord.status !== "ACTIVE") continue;
    const elapsedMs = now - (ord.lastReleasedAt || ord.createdAt);
    if (elapsedMs < minElapsedMs) continue;

    const room = Math.max(0, ord.maxOutUSDT - ord.earnedUSDT);
    if (room <= EPS) {
      ord.status = "OUT";
      continue;
    }

    const dailyRate = ord.customDailyRate ?? state.config.compute.dailyStaticRate;
    const rawGross = (ord.principalUSDT * dailyRate * elapsedMs) / DAY_MS;
    const grossRelease = round6(Math.min(room, rawGross));
    if (grossRelease <= EPS) continue;

    const staticNetGive = round6(grossRelease * (1 - dynamicCapRatio));

    ord.earnedUSDT = round6(ord.earnedUSDT + grossRelease);
    ord.staticEarnedUSDT = round6((ord.staticEarnedUSDT || 0) + staticNetGive);
    ord.lastReleasedAt = now;
    ord.releaseCount = Math.round(((ord.releaseCount || 0) + elapsedMs / DAY_MS) * 100) / 100;

    if (ord.maxOutUSDT - ord.earnedUSDT <= 1e-5) {
      ord.earnedUSDT = ord.maxOutUSDT;
      ord.status = "OUT";
    }

    const owner = state.users[ord.user];
    if (owner) {
      owner.pendingComputeUSDT = round6(owner.pendingComputeUSDT + staticNetGive);
      owner.totalStaticUSDT = round6(owner.totalStaticUSDT + staticNetGive);
    }

    ordersAccrued += 1;
    totalStaticReleasedUSDT = round6(totalStaticReleasedUSDT + staticNetGive);

    const dyn = distributeDynamicForGross(state, ord.user, grossRelease, {
      levelByNum,
      dynamicCapRatio,
      root,
    });
    totalDynamicReleasedUSDT = round6(totalDynamicReleasedUSDT + dyn);
  }

  return { ordersAccrued, totalStaticReleasedUSDT, totalDynamicReleasedUSDT };
}

/**
 * 计算某用户当前有效订单的每秒实时产矿速率（供前端每秒丝滑跳动展示）
 */
export function getUserRealtimeRates(state, address) {
  const activeOrders = getActiveOrdersFIFO(state, address);
  const dynamicCapRatio = state.config.compute.dynamicCapRatio;
  let grossPerSec = 0;
  for (const ord of activeOrders) {
    const dailyRate = ord.customDailyRate ?? state.config.compute.dailyStaticRate;
    grossPerSec += (ord.principalUSDT * dailyRate) / 86400;
  }
  const netStaticPerSec = grossPerSec * (1 - dynamicCapRatio);
  return {
    grossPerSecUSDT: grossPerSec,
    netStaticPerSecUSDT: netStaticPerSec,
  };
}

/**
 * 4. 算力按周期推进释放（保留供管理员手动推进整 24h 周期与自动化单元测试）
 */
export function runComputeRollingRelease(state, { now = Date.now(), forceOneCycle = false } = {}) {
  const intervalMs = state.config.compute.releaseIntervalHours * 3600_000;
  const levels = state.config.compute.levels;
  const levelByNum = new Map(levels.map((l) => [l.level, l]));
  const dynamicCapRatio = state.config.compute.dynamicCapRatio;
  const root = normAddr(state.config.contracts.rootAccount);

  let ordersReleased = 0;
  let totalStaticReleasedUSDT = 0;
  let totalDynamicReleasedUSDT = 0;

  for (const ord of state.orders) {
    if (ord.status !== "ACTIVE") continue;

    const cyclesDue = forceOneCycle
      ? 1
      : Math.floor((now - ord.lastReleasedAt) / intervalMs);
    if (cyclesDue <= 0) continue;

    for (let c = 0; c < cyclesDue; c++) {
      if (ord.status !== "ACTIVE") break;
      const room = Math.max(0, ord.maxOutUSDT - ord.earnedUSDT);
      if (room <= EPS) {
        ord.status = "OUT";
        break;
      }

      const dailyRate = ord.customDailyRate ?? state.config.compute.dailyStaticRate;
      const baseDailyOutput = round6(ord.principalUSDT * dailyRate);
      const grossRelease = round6(Math.min(room, baseDailyOutput));
      const staticNetGive = round6(grossRelease * (1 - dynamicCapRatio));

      ord.earnedUSDT = round6(ord.earnedUSDT + grossRelease);
      ord.staticEarnedUSDT = round6((ord.staticEarnedUSDT || 0) + staticNetGive);
      ord.releaseCount = Math.round(((ord.releaseCount || 0) + 1) * 100) / 100;
      ord.lastReleasedAt = forceOneCycle ? now : ord.lastReleasedAt + intervalMs;

      if (ord.maxOutUSDT - ord.earnedUSDT <= 1e-5) {
        ord.earnedUSDT = ord.maxOutUSDT;
        ord.status = "OUT";
      }

      const owner = state.users[ord.user];
      if (owner) {
        owner.pendingComputeUSDT = round6(owner.pendingComputeUSDT + staticNetGive);
        owner.totalStaticUSDT = round6(owner.totalStaticUSDT + staticNetGive);
      }

      ordersReleased += 1;
      totalStaticReleasedUSDT = round6(totalStaticReleasedUSDT + staticNetGive);

      const dyn = distributeDynamicForGross(state, ord.user, grossRelease, {
        levelByNum,
        dynamicCapRatio,
        root,
      });
      totalDynamicReleasedUSDT = round6(totalDynamicReleasedUSDT + dyn);
    }
  }

  if (ordersReleased > 0) {
    state.settlementLogs.unshift({
      type: "COMPUTE_ROLLING_RELEASE",
      timestamp: now,
      ordersReleased,
      totalStaticReleasedUSDT,
      totalDynamicReleasedUSDT,
      note: `算力满 ${state.config.compute.releaseIntervalHours}h 滚动释放完成`,
    });
    if (state.settlementLogs.length > 100) state.settlementLogs.length = 100;
  }

  return { ordersReleased, totalStaticReleasedUSDT, totalDynamicReleasedUSDT };
}
