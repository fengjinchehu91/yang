import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyState } from "../src/store.mjs";
import { bindReferrer, buildNetworkSnapshot } from "../src/engine/referralTree.mjs";
import { recordComputeDeposit, runComputeRollingRelease } from "../src/engine/computeEngine.mjs";
import { recordLPAdd, recordLPRemove, getUserLPSummary, runDailyLPRolloverSettlement } from "../src/engine/lpEngine.mjs";
import { buildLeaderboard } from "../src/engine/leaderboard.mjs";

const A = (n) => `0x${String(n).padStart(40, "0")}`;

test("1. 算力入场 60/20/8/8/4 拆分 + 4% 直推秒到账 + 大单顶满 3 倍出局烧伤上推", () => {
  const state = createEmptyState();
  const root = state.config.contracts.rootAccount;
  const t0 = 1_700_000_000_000;

  // 链路：root -> U2 (投 1000 U, 上限 3000) -> U3 (投 200 U, 上限 600) -> U4 (投 20,000 U)
  bindReferrer(state, A(2), root, t0);
  recordComputeDeposit(state, { user: A(2), amountUSDT: 1000, now: t0 });

  bindReferrer(state, A(3), A(2), t0);
  recordComputeDeposit(state, { user: A(3), amountUSDT: 200, now: t0 });
  // U2 应秒到 200 * 4% = 8 USDT
  assert.equal(state.users[A(2)].instantReferralUSDT, 8);

  // U4 挂在 U3 下投 20,000 U -> 4% 直推 = 800 U
  // U3 只有 200 U（3 倍上限 600 U），所以 U3 最多拿 600 U 立刻 3 倍出局，溢出 200 U 烧伤往上推给 U2！
  bindReferrer(state, A(4), A(3), t0);
  const res = recordComputeDeposit(state, { user: A(4), amountUSDT: 20000, now: t0 });

  assert.equal(res.split.buybackUSDT, 12000); // 60%
  assert.equal(res.split.treasuryUSDT, 4000); // 20%
  assert.equal(res.split.lpPoolUSDT, 1600);   // 8%
  assert.equal(res.split.teamPoolUSDT, 1600); // 8%
  assert.equal(res.split.referralUSDT, 800);  // 4%

  assert.deepEqual(res.instantReferral.payouts, [
    { recipient: A(3), amountUSDT: 600 },
    { recipient: A(2), amountUSDT: 200 },
  ]);
  assert.equal(res.instantReferral.overflowUSDT, 0);

  // 验证 U3 订单已自动标记 OUT 出局，且推广资格失效！
  const u3Order = state.orders.find((o) => o.user === A(3));
  assert.equal(u3Order.status, "OUT");
  assert.equal(u3Order.earnedUSDT, 600);
  const snap = buildNetworkSnapshot(state);
  assert.equal(snap.metrics.get(A(3)).hasPromoRight, false);
});

test("2. 纯静态实拿 1.0%/天，严格 300 天整拿满 3 倍出局；动态 V4 连续同级按档 2% 均分严锁 30% 硬顶", () => {
  const state = createEmptyState();
  const root = state.config.contracts.rootAccount;
  const t0 = 1_700_000_000_000;
  const DAY = 86400_000;

  // 纯静态用户 U10 投 1000 U
  bindReferrer(state, A(10), root, t0);
  recordComputeDeposit(state, { user: A(10), amountUSDT: 1000, now: t0 });

  // 23 小时还不释放
  let r = runComputeRollingRelease(state, { now: t0 + 23 * 3600_000 });
  assert.equal(r.ordersReleased, 0);

  // 推进整 300 天：正好拿满 3000 U 出局
  r = runComputeRollingRelease(state, { now: t0 + 300 * DAY });
  const ord = state.orders.find((o) => o.user === A(10));
  assert.equal(ord.status, "OUT");
  assert.equal(ord.earnedUSDT, 3000); // 展示 3.00x 满额出局
  assert.equal(state.users[A(10)].pendingComputeUSDT, 2100); // 内扣 30% 动态后纯静态实拿 2.1 倍

  // 再测连续 V4 -> V4 -> V4 平级按档 2% 固定均分不穿仓！
  // 链路：root -> V4Top(A20) -> V4Mid(A21) -> V4Low(A22) -> Buyer(A23, 投 10,000 U)
  bindReferrer(state, A(20), root, t0);
  bindReferrer(state, A(21), A(20), t0);
  bindReferrer(state, A(22), A(21), t0);
  bindReferrer(state, A(23), A(22), t0);

  // 各自投 10,000 U 保持充足 3x 额度
  recordComputeDeposit(state, { user: A(20), amountUSDT: 10000, now: t0 });
  recordComputeDeposit(state, { user: A(21), amountUSDT: 10000, now: t0 });
  recordComputeDeposit(state, { user: A(22), amountUSDT: 10000, now: t0 });
  recordComputeDeposit(state, { user: A(23), amountUSDT: 10000, now: t0 });

  // 给三个节点各自补足第二条线 200,000 U 形成真实 V4 小区业绩
  for (const [leader, leg] of [[A(20), A(30)], [A(21), A(31)], [A(22), A(32)]]) {
    bindReferrer(state, leg, leader, t0);
    recordComputeDeposit(state, { user: leg, amountUSDT: 200000, now: t0 });
  }
  // 给 A22 再加一条大区 300,000 U，确保 200,000 U 是小区
  bindReferrer(state, A(33), A(22), t0);
  recordComputeDeposit(state, { user: A(33), amountUSDT: 300000, now: t0 });

  const snap = buildNetworkSnapshot(state);
  assert.equal(snap.metrics.get(A(22)).levelName, "V4");
  assert.equal(snap.metrics.get(A(21)).levelName, "V4");
  assert.equal(snap.metrics.get(A(20)).levelName, "V4");

  // 单独给 A23 的 10,000 U 订单推进 24 小时（每日 1% = 100 U）
  const before22 = state.users[A(22)].totalDynamicUSDT;
  const before21 = state.users[A(21)].totalDynamicUSDT;
  const before20 = state.users[A(20)].totalDynamicUSDT;

  // 只让 A23 订单到点释放
  for (const o of state.orders) {
    if (o.user !== A(23)) o.lastReleasedAt = t0 + DAY;
  }
  runComputeRollingRelease(state, { now: t0 + DAY });

  // A22 拿 V4 极差 16% = 16 U；上面两个平级 V4 (A21, A20) 均分 V4 平级档 2% = 2 U => 各拿 1 U！
  assert.equal(state.users[A(22)].totalDynamicUSDT - before22, 16);
  assert.equal(state.users[A(21)].totalDynamicUSDT - before21, 1);
  assert.equal(state.users[A(20)].totalDynamicUSDT - before20, 1);
});

test("3. 非托管钱包自持 LP：满 24h 生效 + 每日 50% 滚存 USDT 分红 + 90% 本人 / 10% 无门槛直推 + 龙虎榜排除根地址", () => {
  const state = createEmptyState();
  const root = state.config.contracts.rootAccount;
  const t0 = 1_700_000_000_000;
  const HOUR = 3600_000;

  // RefA(A50) 没买任何算力（0 U），推荐了 HolderB(A51)
  bindReferrer(state, A(50), root, t0);
  bindReferrer(state, A(51), A(50), t0);

  // 给 LP 池注入 1000 USDT
  state.pools.lpDividendPoolUSDT = 1000;

  // HolderB 加 100 LP（t0），20 小时后尚未满 24h -> 不分红
  recordLPAdd(state, { user: A(51), amountLP: 100, now: t0 });
  assert.equal(getUserLPSummary(state, A(51), t0 + 20 * HOUR).eligibleLP, 0);

  // 又在 t0 + 20h 加了 50 LP，然后撤掉 30 LP（LIFO 优先扣最新未满 24h 的 50 LP -> 老的 100 LP 完好保留！）
  recordLPAdd(state, { user: A(51), amountLP: 50, now: t0 + 20 * HOUR });
  recordLPRemove(state, { user: A(51), amountLP: 30 });
  assert.equal(getUserLPSummary(state, A(51), t0 + 24 * HOUR).eligibleLP, 100);

  // 满 24 小时执行每日 50% 滚存分红：1000 * 50% = 500 U
  // HolderB 拿 90% = 450 U；推荐人 RefA（虽然 0 算力！）无门槛拿 10% = 50 U；池子剩 500 U 滚存明日！
  const log = runDailyLPRolloverSettlement(state, { now: t0 + 24 * HOUR });
  assert.equal(log.distributedUSDT, 500);
  assert.equal(log.rolledOverUSDT, 500);
  assert.equal(state.users[A(51)].pendingLPUSDT, 450);
  assert.equal(state.users[A(50)].pendingLPUSDT, 50);

  // 验证龙虎榜排除创世根地址
  const lb = buildLeaderboard(state, A(51), t0 + 24 * HOUR);
  assert.equal(lb.lpGuardians.items.length, 1);
  assert.equal(lb.lpGuardians.items[0].address, A(51));
});
