import { normAddr } from "../store.mjs";

/**
 * 推荐关系管理 + V1~V6 大小区有效业绩引擎
 * 铁律：
 *  1. 只统计当前未出局的有效在投订单本金（3 倍出局立刻剔除）
 *  2. 本人本金不算，LP 金额不算
 *  3. 剔除有效业绩最大的一条直推线（大区），其余所有分支有效在投本金之和 = 小区有效业绩
 *  4. 等级随新入金与订单出局实时动态升降
 */

export function ensureUserRecord(state, address, referrer = null, now = Date.now()) {
  const addr = normAddr(address);
  if (!state.users[addr]) {
    const root = normAddr(state.config.contracts.rootAccount);
    let ref = referrer ? normAddr(referrer) : root;
    if (ref === addr || !state.users[ref]) ref = root;
    state.users[addr] = {
      address: addr,
      referrer: addr === root ? null : ref,
      boundAt: now,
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
  return state.users[addr];
}

export function bindReferrer(state, userAddress, referrerAddress, now = Date.now()) {
  const user = normAddr(userAddress);
  const ref = normAddr(referrerAddress);

  if (!ref || !/^0x[0-9a-f]{40}$/.test(ref)) {
    throw new Error("必须填写有效的推荐人钱包地址才能绑定");
  }
  if (user === ref) throw new Error("禁止绑定自己为推荐人");
  if (state.users[user] && state.users[user].referrer) {
    throw new Error("该地址已永久绑定推荐人，不可重复修改");
  }
  if (!state.users[ref]) {
    throw new Error("推荐人地址尚未注册，请核对后再试");
  }

  // 防环检查
  let cursor = state.users[ref]?.referrer;
  let guard = 0;
  while (cursor && guard < 128) {
    if (cursor === user) throw new Error("检测到循环推荐链路");
    cursor = state.users[cursor]?.referrer;
    guard++;
  }

  return ensureUserRecord(state, user, ref, now);
}

/**
 * 铁律校验：未绑定推荐关系禁止入金或添加 LP
 */
export function assertUserBound(state, userAddress, referrerAddress = null, now = Date.now()) {
  const user = normAddr(userAddress);
  const root = normAddr(state.config.contracts.rootAccount);
  if (user === root) return state.users[root];
  if (state.users[user] && state.users[user].referrer) {
    return state.users[user];
  }
  if (referrerAddress) {
    return bindReferrer(state, user, referrerAddress, now);
  }
  throw new Error("必须先绑定推荐人关系才能入金或添加 LP");
}

/**
 * 构建全网伞下孩子索引与每个地址的「当前有效在投本金」映射
 */
export function buildNetworkSnapshot(state) {
  const childrenMap = new Map(); // ref -> [childAddr...]
  const selfEffectiveMap = new Map(); // addr -> 自身未出局有效本金（用于判断 >= 200U 推广权）
  const teamContributionMap = new Map(); // addr -> 计入上级小区业绩的有效在投本金

  for (const addr of Object.keys(state.users)) {
    childrenMap.set(addr, []);
    selfEffectiveMap.set(addr, 0);
    teamContributionMap.set(addr, 0);
  }

  for (const [addr, u] of Object.entries(state.users)) {
    if (u.referrer && childrenMap.has(u.referrer)) {
      childrenMap.get(u.referrer).push(addr);
    }
  }

  for (const ord of state.orders) {
    if (ord.status !== "ACTIVE") continue;
    const rem = ord.maxOutUSDT - ord.earnedUSDT;
    if (rem <= 1e-8) continue;

    if (ord.countsForPromo !== false) {
      selfEffectiveMap.set(ord.user, (selfEffectiveMap.get(ord.user) || 0) + ord.principalUSDT);
    }
    if (ord.countsForTeam !== false) {
      teamContributionMap.set(ord.user, (teamContributionMap.get(ord.user) || 0) + ord.principalUSDT);
    }
  }

  // 递归汇总每个节点的整棵子树有效业绩（含该节点自身，供父级按直推线统计）
  const subtreeCache = new Map();
  const getSubtreeTotal = (addr, visiting = new Set()) => {
    if (subtreeCache.has(addr)) return subtreeCache.get(addr);
    if (visiting.has(addr)) return 0;
    visiting.add(addr);
    let total = teamContributionMap.get(addr) || 0;
    const kids = childrenMap.get(addr) || [];
    for (const k of kids) {
      total += getSubtreeTotal(k, visiting);
    }
    visiting.delete(addr);
    subtreeCache.set(addr, total);
    return total;
  };

  const metrics = new Map();
  const levels = state.config.compute.levels;
  const promoThreshold = state.config.compute.promoUnlockUSDT;

  for (const addr of Object.keys(state.users)) {
    const kids = childrenMap.get(addr) || [];
    const legPerformances = kids.map((k) => ({
      child: k,
      volume: getSubtreeTotal(k),
    }));
    legPerformances.sort((a, b) => b.volume - a.volume);

    const totalTeamUSDT = legPerformances.reduce((s, x) => s + x.volume, 0);
    const bigZoneUSDT = legPerformances.length > 0 ? legPerformances[0].volume : 0;
    const smallZoneUSDT = Math.max(0, totalTeamUSDT - bigZoneUSDT);

    const selfEffectiveUSDT = selfEffectiveMap.get(addr) || 0;
    const hasPromoRight = selfEffectiveUSDT >= promoThreshold;

    // 根据小区业绩匹配 V1~V6
    let naturalLevel = 0;
    for (const lv of levels) {
      if (smallZoneUSDT >= lv.minSmallZoneUSDT) {
        naturalLevel = lv.level;
      }
    }

    const guaranteed = state.users[addr]?.guaranteedLevel || 0;
    const effectiveLevel = Math.max(naturalLevel, guaranteed);

    // 下一级目标
    const nextLvCfg = levels.find((l) => l.level === effectiveLevel + 1) || null;

    metrics.set(addr, {
      address: addr,
      selfEffectiveUSDT,
      hasPromoRight,
      directCount: kids.length,
      legPerformances,
      totalTeamUSDT,
      bigZoneUSDT,
      smallZoneUSDT,
      naturalLevel,
      effectiveLevel,
      levelName: effectiveLevel > 0 ? `V${effectiveLevel}` : "V0",
      nextLevelName: nextLvCfg ? nextLvCfg.name : "MAX",
      nextLevelGapUSDT: nextLvCfg ? Math.max(0, nextLvCfg.minSmallZoneUSDT - smallZoneUSDT) : 0,
    });
  }

  return { childrenMap, metrics };
}

/**
 * 获取从某用户出发向上的全部推荐祖先链（不含自己，防环上限 128 层）
 */
export function getUplineChain(state, userAddress) {
  const chain = [];
  const seen = new Set([normAddr(userAddress)]);
  let cur = state.users[normAddr(userAddress)]?.referrer;
  while (cur && !seen.has(cur) && chain.length < 128) {
    seen.add(cur);
    chain.push(cur);
    cur = state.users[cur]?.referrer;
  }
  return chain;
}
