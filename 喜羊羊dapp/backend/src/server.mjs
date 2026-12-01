import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { StateStore, normAddr, createDemoSeedState, createEmptyState, ensureDailyDepositBucket, getUTC8DateKey } from "./store.mjs";
import { loadEnvFile } from "./env.mjs";
import { assertUserBound, bindReferrer, buildNetworkSnapshot, ensureUserRecord } from "./engine/referralTree.mjs";
import {
  accrueComputeRealtime,
  getActiveOrdersFIFO,
  getUserRealtimeRates,
  previewInstantReferralSplit,
  recordComputeDeposit,
  runComputeRollingRelease,
} from "./engine/computeEngine.mjs";
import {
  getGlobalEligibleLP,
  getUserLPSummary,
  recordLPAdd,
  recordLPRemove,
  runDailyLPRolloverSettlement,
} from "./engine/lpEngine.mjs";
import { buildLeaderboard, getRankPeriodWindow, maskAddress, runRankPoolSettlement } from "./engine/leaderboard.mjs";
import { EIP712Signer, verifyPersonalMessage } from "./chain/signer.mjs";
import { syncOnChainMetrics } from "./chain/chainSync.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 自动加载 backend/.env（不覆盖显式传入的环境变量）
loadEnvFile(path.resolve(__dirname, "../.env"));
const DATA_PATH = process.env.DATA_PATH || path.resolve(__dirname, "../data/state.json");
const FRONTEND_DIR = path.resolve(__dirname, "../../frontend");
const HOST = (process.env.HOST || "127.0.0.1").trim();
const PORT = Number(process.env.PORT || 3088);
// 仅在显式配置 ADMIN_TOKEN 环境变量时才允许 API Token 方式（移除不安全的默认硬编码密码）
const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || "").trim();
// 仅在显式设置 ALLOW_LOCAL_PREVIEW=1 时允许本机 127.0.0.1 临时预览管理台 UI（生产环境绝不开启）
const ALLOW_LOCAL_PREVIEW = process.env.ALLOW_LOCAL_PREVIEW === "1";
// 隐藏管理端路径，可通过环境变量 ADMIN_PATH=/ops-xxxx 自定义，默认 /admin
const ADMIN_PATH = (() => {
  const raw = (process.env.ADMIN_PATH || "/admin").trim();
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  return normalized.replace(/\/+$/, "") || "/admin";
})();
// 管理员钱包白名单（逗号分隔，全部转小写）
const ADMIN_WALLETS = new Set(
  (process.env.ADMIN_WALLETS || "")
    .split(",")
    .map((s) => normAddr(s))
    .filter((a) => /^0x[0-9a-f]{40}$/.test(a))
);

// 钱包签名挑战与会话状态（内存存储，重启自动失效）
const adminChallenges = new Map(); // addr -> { nonce, message, expiresAt }
const adminSessions = new Map();   // token -> { address, expiresAt }
const authFailures = new Map();    // ip -> { count, lockedUntil }
const CHALLENGE_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 12 * 3600_000;
const LOCK_TTL_MS = 10 * 60_000;
const MAX_AUTH_FAILURES = 6;

const store = new StateStore(DATA_PATH, { seedDemo: process.env.RESET_EMPTY !== "1" });
const signer = new EIP712Signer();

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJSON(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Admin-Token,X-Admin-Session",
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function toWeiStr(amountNum) {
  const scaled = BigInt(Math.round(Number(amountNum) * 1e6));
  return (scaled * 10n ** 12n).toString();
}

function getNextMidnightUTC8(now = Date.now()) {
  const offset = 8 * 3600_000;
  const local = now + offset;
  const nextDay = Math.floor(local / 86400_000 + 1) * 86400_000;
  return nextDay - offset;
}

function buildOverviewData() {
  const s = store.state;
  const { metrics } = buildNetworkSnapshot(s);
  const { totalEligibleLP, holders } = getGlobalEligibleLP(s);

  let totalActivePrincipal = 0;
  let totalRemainingLiability = 0;
  let activeOrderCount = 0;
  for (const ord of s.orders) {
    if (ord.status === "ACTIVE") {
      activeOrderCount++;
      totalActivePrincipal += ord.principalUSDT;
      totalRemainingLiability += Math.max(0, ord.maxOutUSDT - ord.earnedUSDT);
    }
  }

  const levelCounts = { V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };
  for (const m of metrics.values()) {
    if (m.effectiveLevel >= 1 && m.effectiveLevel <= 6) {
      levelCounts[`V${m.effectiveLevel}`]++;
    }
  }

  const nextLPPayoutUSDT = s.pools.lpDividendPoolUSDT * s.config.lp.dailyDistributeRatio;
  const estLPAPR =
    s.config.market.lpDepthUSDT > 0
      ? ((nextLPPayoutUSDT * 365) / s.config.market.lpDepthUSDT) * 100
      : 186.4;

  const { key: todayKey, bucket: todayBucket } = ensureDailyDepositBucket(s);
  const cmpGlobalLimit = Number(s.config.compute.dailyGlobalDepositLimitUSDT || 0);
  const cmpGlobalUsed = Math.round(Number(todayBucket.computeGlobalUSDT || 0) * 100) / 100;
  const lpGlobalLimit = Number(s.config.lp.dailyGlobalDepositLimitUSDT || 0);
  const lpGlobalUsed = Math.round(Number(todayBucket.lpGlobalUSDT || 0) * 100) / 100;

  return {
    brand: s.config.brand,
    contracts: s.config.contracts,
    market: s.config.market,
    links: s.config.links,
    dailyLimits: {
      dateUTC8: todayKey,
      computeGlobalLimitUSDT: cmpGlobalLimit,
      computeGlobalUsedUSDT: cmpGlobalUsed,
      computeGlobalRemainingUSDT: cmpGlobalLimit > 0 ? Math.max(0, Math.round((cmpGlobalLimit - cmpGlobalUsed) * 100) / 100) : null,
      computeUserLimitUSDT: Number(s.config.compute.dailyUserDepositLimitUSDT || 0),
      lpGlobalLimitUSDT: lpGlobalLimit,
      lpGlobalUsedUSDT: lpGlobalUsed,
      lpGlobalRemainingUSDT: lpGlobalLimit > 0 ? Math.max(0, Math.round((lpGlobalLimit - lpGlobalUsed) * 100) / 100) : null,
      lpUserLimitUSDT: Number(s.config.lp.dailyUserDepositLimitUSDT || 0),
    },
    rules: {
      minDepositUSDT: s.config.compute.minDepositUSDT,
      promoUnlockUSDT: s.config.compute.promoUnlockUSDT,
      minClaimUSDT: s.config.compute.minClaimUSDT,
      outMultiplier: s.config.compute.outMultiplier,
      dailyStaticRate: s.config.compute.dailyStaticRate,
      dynamicCapRatio: s.config.compute.dynamicCapRatio,
      releaseIntervalHours: s.config.compute.releaseIntervalHours,
      splitBps: s.config.compute.splitBps,
      levels: s.config.compute.levels,
      minLPDepositUSDT: s.config.lp.minDepositUSDT ?? 200,
      lpEligibleHours: s.config.lp.eligibleHours,
      lpDailyDistributeRatio: s.config.lp.dailyDistributeRatio,
      lpDirectReferralRatio: s.config.lp.directReferralRatio,
    },
    stats: {
      totalUsers: Object.keys(s.users).length,
      activeOrderCount,
      totalDepositedUSDT: Math.round(s.pools.totalDepositedUSDT * 100) / 100,
      totalActivePrincipalUSDT: Math.round(totalActivePrincipal * 100) / 100,
      totalRemainingLiabilityUSDT: Math.round(totalRemainingLiability * 100) / 100,
      totalBuybackSpentUSDT: Math.round(s.pools.totalBuybackSpentUSDT * 100) / 100,
      totalProtocolBurnedTokens: Math.round(s.pools.totalBurnedTokens),
      treasuryUSDT: Math.round(s.pools.treasuryUSDT * 100) / 100,
      teamPoolUSDT: Math.round(s.pools.teamPoolUSDT * 100) / 100,
      lpDividendPoolUSDT: Math.round(s.pools.lpDividendPoolUSDT * 100) / 100,
      nextLPPayoutUSDT: Math.round(nextLPPayoutUSDT * 100) / 100,
      nextLPSettleAt: getNextMidnightUTC8(),
      referralDirectPaidUSDT: Math.round(s.pools.referralDirectPaidUSDT * 100) / 100,
      referralOverflowUSDT: Math.round(s.pools.referralOverflowUSDT * 100) / 100,
      tokenReserveBalance: Math.round(s.pools.tokenReserveBalance),
      totalEligibleLP: Math.round(totalEligibleLP * 100) / 100,
      eligibleLPHolderCount: holders.length,
      estLPAPR: Math.round(Math.max(48, Math.min(680, estLPAPR)) * 10) / 10,
      levelCounts,
    },
  };
}

function buildUserProfile(address) {
  const s = store.state;
  const addr = normAddr(address);
  const exists = Boolean(s.users[addr]);
  const u = s.users[addr] || {
    address: addr,
    referrer: null,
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
  };

  const { childrenMap, metrics } = buildNetworkSnapshot(s);
  const m = metrics.get(addr) || {
    selfEffectiveUSDT: 0,
    hasPromoRight: false,
    directCount: 0,
    legPerformances: [],
    totalTeamUSDT: 0,
    bigZoneUSDT: 0,
    smallZoneUSDT: 0,
    effectiveLevel: 0,
    levelName: "V0",
    nextLevelName: "V1",
    nextLevelGapUSDT: s.config.compute.levels[0]?.minSmallZoneUSDT || 5000,
  };

  const userOrders = s.orders
    .filter((o) => o.user === addr)
    .sort((a, b) => b.orderId - a.orderId)
    .map((o) => ({
      orderId: o.orderId,
      principalUSDT: o.principalUSDT,
      maxOutUSDT: o.maxOutUSDT,
      earnedUSDT: Math.round(o.earnedUSDT * 100) / 100,
      remainingUSDT: Math.round(Math.max(0, o.maxOutUSDT - o.earnedUSDT) * 100) / 100,
      progressPct: o.maxOutUSDT > 0 ? Math.min(100, Math.round((o.earnedUSDT / o.maxOutUSDT) * 1000) / 10) : 0,
      status: o.status,
      createdAt: o.createdAt,
      nextReleaseAt: o.lastReleasedAt + s.config.compute.releaseIntervalHours * 3600_000,
      releaseCount: o.releaseCount,
    }));

  const activeOrders = getActiveOrdersFIFO(s, addr);
  const activePrincipal = activeOrders.reduce((sum, o) => sum + o.principalUSDT, 0);
  const activeMaxOut = activeOrders.reduce((sum, o) => sum + o.maxOutUSDT, 0);
  const activeEarned = activeOrders.reduce((sum, o) => sum + o.earnedUSDT, 0);
  const lpSummary = getUserLPSummary(s, addr);
  const { totalEligibleLP } = getGlobalEligibleLP(s);
  const lpSharePct = totalEligibleLP > 0 ? (lpSummary.eligibleLP / totalEligibleLP) * 100 : 0;
  const estNextLPDividendUSDT =
    totalEligibleLP > 0
      ? s.pools.lpDividendPoolUSDT *
        s.config.lp.dailyDistributeRatio *
        (1 - s.config.lp.directReferralRatio) *
        (lpSummary.eligibleLP / totalEligibleLP)
      : 0;

  const directMembers = (childrenMap.get(addr) || []).map((childAddr) => {
    const cm = metrics.get(childAddr);
    return {
      address: childAddr,
      maskedAddress: maskAddress(childAddr),
      levelName: cm?.levelName || "V0",
      selfEffectiveUSDT: Math.round((cm?.selfEffectiveUSDT || 0) * 100) / 100,
      teamTotalUSDT: Math.round(((cm?.totalTeamUSDT || 0) + (cm?.selfEffectiveUSDT || 0)) * 100) / 100,
    };
  });

  const pendingComputeTokens = s.config.market.tokenPriceUSDT > 0
    ? u.pendingComputeUSDT / s.config.market.tokenPriceUSDT
    : 0;

  const { bucket: userTodayBucket } = ensureDailyDepositBucket(s);
  const userCmpUsed = Math.round(Number(userTodayBucket.computeByUser[addr] || 0) * 100) / 100;
  const userLpUsed = Math.round(Number(userTodayBucket.lpByUser[addr] || 0) * 100) / 100;
  const rates = getUserRealtimeRates(s, addr);

  return {
    address: addr,
    maskedAddress: maskAddress(addr),
    nickname: u.nickname || "",
    avatar: u.avatar || "",
    registered: exists,
    referrer: u.referrer,
    referrerMasked: u.referrer ? maskAddress(u.referrer) : null,
    serverNow: Date.now(),
    todayUsage: {
      computeUSDT: userCmpUsed,
      lpUSDT: userLpUsed,
    },
    compute: {
      activePrincipalUSDT: Math.round(activePrincipal * 100) / 100,
      activeMaxOutUSDT: Math.round(activeMaxOut * 100) / 100,
      activeEarnedUSDT: Math.round(activeEarned * 10000) / 10000,
      activeRemainingUSDT: Math.round(Math.max(0, activeMaxOut - activeEarned) * 10000) / 10000,
      activeMultiplier: activePrincipal > 0 ? Math.round((activeEarned / activePrincipal) * 10000) / 10000 : 0,
      hasPromoRight: m.hasPromoRight,
      pendingComputeUSDT: Math.round(u.pendingComputeUSDT * 1000000) / 1000000,
      pendingComputeTokens: Math.round(pendingComputeTokens * 10000) / 10000,
      realtimeNetPerSecUSDT: rates.netStaticPerSecUSDT,
      realtimeGrossPerSecUSDT: rates.grossPerSecUSDT,
      claimedComputeUSDT: Math.round(u.claimedComputeUSDT * 100) / 100,
      claimedComputeTokens: Math.round(u.claimedComputeTokens * 100) / 100,
      instantReferralUSDT: Math.round(u.instantReferralUSDT * 100) / 100,
      totalStaticUSDT: Math.round(u.totalStaticUSDT * 10000) / 10000,
      totalDynamicUSDT: Math.round(u.totalDynamicUSDT * 10000) / 10000,
      orders: userOrders,
    },
    lp: {
      ...lpSummary,
      lpSharePct: Math.round(lpSharePct * 1000) / 1000,
      estNextLPDividendUSDT: Math.round(estNextLPDividendUSDT * 100) / 100,
      pendingLPUSDT: Math.round(u.pendingLPUSDT * 100) / 100,
      claimedLPUSDT: Math.round(u.claimedLPUSDT * 100) / 100,
      totalLPDividendUSDT: Math.round(u.totalLPDividendUSDT * 100) / 100,
      totalLPReferralUSDT: Math.round(u.totalLPReferralUSDT * 100) / 100,
    },
    network: {
      level: m.effectiveLevel,
      levelName: m.levelName,
      nextLevelName: m.nextLevelName,
      nextLevelGapUSDT: Math.round(m.nextLevelGapUSDT * 100) / 100,
      directCount: m.directCount,
      totalTeamUSDT: Math.round(m.totalTeamUSDT * 100) / 100,
      bigZoneUSDT: Math.round(m.bigZoneUSDT * 100) / 100,
      smallZoneUSDT: Math.round(m.smallZoneUSDT * 100) / 100,
      directMembers,
    },
    recentClaims: s.claims.filter((c) => c.user === addr).slice(0, 20),
  };
}

function getClientIp(req) {
  return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
}

function checkRateLimit(req, res) {
  const ip = getClientIp(req);
  const rec = authFailures.get(ip);
  if (rec && rec.lockedUntil > Date.now()) {
    const mins = Math.ceil((rec.lockedUntil - Date.now()) / 60_000);
    sendJSON(res, 429, { error: `鉴权失败次数过多，请 ${mins} 分钟后再试` });
    return false;
  }
  return true;
}

function recordAuthFailure(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const rec = authFailures.get(ip) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_AUTH_FAILURES) {
    rec.lockedUntil = now + LOCK_TTL_MS;
    rec.count = 0;
  }
  authFailures.set(ip, rec);
}

function clearAuthFailure(req) {
  authFailures.delete(getClientIp(req));
}

function requireAdmin(req, res) {
  const sessionToken = String(req.headers["x-admin-session"] || "").trim();
  if (sessionToken) {
    const sess = adminSessions.get(sessionToken);
    if (sess && sess.expiresAt > Date.now()) {
      req.adminAddress = sess.address;
      return true;
    }
    if (sess) adminSessions.delete(sessionToken);
  }
  const token = String(req.headers["x-admin-token"] || "").trim();
  if (ADMIN_TOKEN && token && token === ADMIN_TOKEN) {
    req.adminAddress = "ENV_ADMIN_TOKEN";
    return true;
  }
  sendJSON(res, 401, { error: "未授权访问：请使用白名单管理员钱包签名登录" });
  return false;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,X-Admin-Token,X-Admin-Session",
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  try {
    // ==================== 公开 DApp API ====================
    if (req.method === "GET" && pathname === "/api/overview") {
      return sendJSON(res, 200, buildOverviewData());
    }

    if (req.method === "GET" && pathname === "/api/user") {
      const acc = accrueComputeRealtime(store.state, { now: Date.now(), minElapsedMs: 1000 });
      if (acc.ordersAccrued > 0) store.save();
      const addr = url.searchParams.get("address") || "0x7a9f000000000000000000000000000000009f2e";
      return sendJSON(res, 200, buildUserProfile(addr));
    }

    if (req.method === "GET" && pathname === "/api/leaderboard") {
      const viewer = url.searchParams.get("address") || "";
      return sendJSON(res, 200, buildLeaderboard(store.state, viewer));
    }

    if (req.method === "POST" && pathname === "/api/bind") {
      const { user, referrer } = await readBody(req);
      if (!user) return sendJSON(res, 400, { error: "缺少钱包地址" });
      bindReferrer(store.state, user, referrer);
      store.save();
      return sendJSON(res, 200, { ok: true, profile: buildUserProfile(user) });
    }

    if (req.method === "POST" && pathname === "/api/user/profile") {
      const { user, nickname = "", avatar = "" } = await readBody(req);
      const addr = normAddr(user);
      if (!/^0x[0-9a-f]{40}$/.test(addr)) {
        return sendJSON(res, 400, { error: "缺少有效的钱包地址" });
      }
      const cleanName = String(nickname || "").replace(/[\r\n<>]/g, "").trim().slice(0, 16);
      const cleanAvatar = String(avatar || "").trim();
      if (cleanAvatar) {
        const isPreset = /^\/assets\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(cleanAvatar);
        const isDataUrl = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(cleanAvatar);
        if (!isPreset && !isDataUrl) {
          return sendJSON(res, 400, { error: "头像格式无效，请上传 PNG/JPG/WebP 图片或选择预设头像" });
        }
        if (cleanAvatar.length > 160_000) {
          return sendJSON(res, 400, { error: "头像图片过大，请重新选择或裁剪" });
        }
      }
      const u = ensureUserRecord(store.state, addr);
      u.nickname = cleanName;
      u.avatar = cleanAvatar;
      store.save();
      return sendJSON(res, 200, { ok: true, profile: buildUserProfile(addr) });
    }

    if (req.method === "POST" && pathname === "/api/compute/preview-split") {
      const { user, amountUSDT, referrer } = await readBody(req);
      if (!user || !amountUSDT) return sendJSON(res, 400, { error: "缺少 user 或 amountUSDT" });
      const plan = previewInstantReferralSplit(store.state, user, Number(amountUSDT), referrer);
      const deadline = Math.floor(Date.now() / 1000) + 600;
      const recipients = plan.payouts.map((p) => p.recipient);
      const amountsWei = plan.payouts.map((p) => toWeiStr(p.amountUSDT));
      const signed = await signer.signReferralSplit({
        chainId: store.state.config.contracts.chainId,
        protocolAddress: store.state.config.contracts.protocolAddress,
        buyer: user,
        amountWei: toWeiStr(amountUSDT),
        nonce: 0,
        recipients,
        amountsWei,
        deadline,
      });
      return sendJSON(res, 200, { ...plan, deadline, ...signed });
    }

    if (req.method === "POST" && pathname === "/api/compute/deposit") {
      const { user, amountUSDT, referrer } = await readBody(req);
      if (!user || !amountUSDT) return sendJSON(res, 400, { error: "缺少 user 或 amountUSDT" });
      const result = recordComputeDeposit(store.state, {
        user,
        amountUSDT: Number(amountUSDT),
        referrer,
      });
      store.save();
      return sendJSON(res, 200, { ok: true, ...result, profile: buildUserProfile(user) });
    }

    if (req.method === "POST" && pathname === "/api/lp/add") {
      const { user, amountLP, amountUSDT, referrer } = await readBody(req);
      if (!user) return sendJSON(res, 400, { error: "缺少钱包地址" });
      const addr = normAddr(user);
      assertUserBound(store.state, addr, referrer);
      let finalLP = Number(amountLP || 0);
      let zapDetail = null;
      const usd = Number(amountUSDT || 0);
      if (usd > 0) {
        const minLP = Number(store.state.config.lp.minDepositUSDT ?? 200);
        if (usd < minLP) return sendJSON(res, 400, { error: `USDT 一键组 LP 最低 ${minLP} USDT 起步` });
        const { bucket } = ensureDailyDepositBucket(store.state);
        const lpGlobalLimit = Number(store.state.config.lp.dailyGlobalDepositLimitUSDT || 0);
        const lpUserLimit = Number(store.state.config.lp.dailyUserDepositLimitUSDT || 0);
        const usedGlobal = Number(bucket.lpGlobalUSDT || 0);
        const usedUser = Number(bucket.lpByUser[addr] || 0);
        if (lpGlobalLimit > 0 && usedGlobal + usd > lpGlobalLimit + 1e-6) {
          const left = Math.max(0, Math.round((lpGlobalLimit - usedGlobal) * 100) / 100);
          return sendJSON(res, 400, { error: `今日全网 LP 入金额度已达上限（剩余 $${left.toLocaleString()}），请明日 00:00 后再试` });
        }
        if (lpUserLimit > 0 && usedUser + usd > lpUserLimit + 1e-6) {
          const left = Math.max(0, Math.round((lpUserLimit - usedUser) * 100) / 100);
          return sendJSON(res, 400, { error: `您今日 LP 入金额度已达上限（剩余 $${left.toLocaleString()}），请明日 00:00 后再试` });
        }
        const mk = store.state.config.market;
        const halfUSD = usd / 2;
        const tokenBought = Math.round(((halfUSD * 0.98) / Math.max(0.000001, mk.tokenPriceUSDT)) * 100) / 100;
        const bnbSwapped = Math.round((halfUSD / Math.max(1, mk.bnbPriceUSDT)) * 10000) / 10000;
        finalLP = Math.max(0.01, Math.round(Math.sqrt(tokenBought * bnbSwapped) * 100) / 100);
        zapDetail = { amountUSDT: usd, tokenBought, bnbSwapped, lpMinted: finalLP };
        bucket.lpGlobalUSDT = Math.round((usedGlobal + usd) * 100) / 100;
        bucket.lpByUser[addr] = Math.round((usedUser + usd) * 100) / 100;
      }
      if (!finalLP || finalLP <= 0) return sendJSON(res, 400, { error: "请输入有效的 USDT 或 LP 数量" });
      const lot = recordLPAdd(store.state, { user: addr, amountLP: finalLP, referrer });
      store.save();
      return sendJSON(res, 200, { ok: true, lot, zap: zapDetail, profile: buildUserProfile(addr) });
    }

    if (req.method === "POST" && pathname === "/api/lp/remove") {
      const { user, amountLP } = await readBody(req);
      if (!user || !amountLP) return sendJSON(res, 400, { error: "缺少 user 或 amountLP" });
      recordLPRemove(store.state, { user, amountLP: Number(amountLP) });
      store.save();
      return sendJSON(res, 200, { ok: true, profile: buildUserProfile(user) });
    }

    if (req.method === "POST" && pathname === "/api/claim") {
      // 领奖瞬间先结算精确到当前秒的实时算力产出
      accrueComputeRealtime(store.state, { now: Date.now(), minElapsedMs: 1000 });
      const { user, category } = await readBody(req);
      const s = store.state;
      const addr = normAddr(user);
      const u = ensureUserRecord(s, addr);
      const minClaim = s.config.compute.minClaimUSDT;

      if (category === "COMPUTE_TOKEN") {
        if (u.pendingComputeUSDT < minClaim) {
          return sendJSON(res, 400, { error: `最低起领金额为 ${minClaim} USDT` });
        }
        const usdAmt = u.pendingComputeUSDT;
        const tokenAmt = Math.round((usdAmt / s.config.market.tokenPriceUSDT) * 100) / 100;
        const claimId = s.nextClaimId++;
        const deadline = Math.floor(Date.now() / 1000) + 600;
        const voucher = await signer.signClaimVoucher({
          chainId: s.config.contracts.chainId,
          vaultAddress: s.config.contracts.vaultAddress,
          claimId,
          user: addr,
          category: 0,
          usdAmountWei: toWeiStr(usdAmt),
          fixedTokenAmountWei: "0",
          deadline,
        });

        u.pendingComputeUSDT = 0;
        u.claimedComputeUSDT = Math.round((u.claimedComputeUSDT + usdAmt) * 100) / 100;
        u.claimedComputeTokens = Math.round((u.claimedComputeTokens + tokenAmt) * 100) / 100;
        s.pools.tokenReserveBalance = Math.max(0, s.pools.tokenReserveBalance - tokenAmt);

        const record = {
          claimId,
          user: addr,
          category: "COMPUTE_TOKEN",
          usdAmount: usdAmt,
          payoutAmount: tokenAmt,
          payoutAsset: s.config.brand.tokenName,
          priceAtClaim: s.config.market.tokenPriceUSDT,
          fee: 0,
          timestamp: Date.now(),
          signature: voucher.signature,
        };
        s.claims.unshift(record);
        store.save();
        return sendJSON(res, 200, {
          ok: true,
          record,
          voucher: {
            claimId,
            category: 0,
            usdAmountWei: toWeiStr(usdAmt),
            fixedTokenAmountWei: "0",
            deadline,
            signature: voucher.signature,
            mode: voucher.mode,
          },
          profile: buildUserProfile(addr),
        });
      }

      if (category === "LP_DIVIDEND_USDT") {
        if (u.pendingLPUSDT < minClaim) {
          return sendJSON(res, 400, { error: `最低起领金额为 ${minClaim} USDT` });
        }
        const usdAmt = u.pendingLPUSDT;
        const claimId = s.nextClaimId++;
        const deadline = Math.floor(Date.now() / 1000) + 600;
        const voucher = await signer.signClaimVoucher({
          chainId: s.config.contracts.chainId,
          vaultAddress: s.config.contracts.vaultAddress,
          claimId,
          user: addr,
          category: 1,
          usdAmountWei: toWeiStr(usdAmt),
          fixedTokenAmountWei: toWeiStr(usdAmt),
          deadline,
        });

        u.pendingLPUSDT = 0;
        u.claimedLPUSDT = Math.round((u.claimedLPUSDT + usdAmt) * 100) / 100;

        const record = {
          claimId,
          user: addr,
          category: "LP_DIVIDEND_USDT",
          usdAmount: usdAmt,
          payoutAmount: usdAmt,
          payoutAsset: "USDT",
          fee: 0,
          timestamp: Date.now(),
          signature: voucher.signature,
        };
        s.claims.unshift(record);
        store.save();
        return sendJSON(res, 200, {
          ok: true,
          record,
          voucher: {
            claimId,
            category: 1,
            usdAmountWei: toWeiStr(usdAmt),
            fixedTokenAmountWei: toWeiStr(usdAmt),
            deadline,
            signature: voucher.signature,
            mode: voucher.mode,
          },
          profile: buildUserProfile(addr),
        });
      }

      return sendJSON(res, 400, { error: "未知领取类别" });
    }

    // ==================== 管理员钱包签名鉴权 API ====================
    if (req.method === "GET" && pathname === "/api/admin/auth/status") {
      const ip = getClientIp(req);
      const isLocal = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
      return sendJSON(res, 200, {
        walletAuthEnabled: true,
        configuredAdminCount: ADMIN_WALLETS.size,
        localPreviewEnabled: ALLOW_LOCAL_PREVIEW && isLocal,
      });
    }

    if (req.method === "POST" && pathname === "/api/admin/auth/local-preview") {
      const ip = getClientIp(req);
      const isLocal = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
      if (!ALLOW_LOCAL_PREVIEW || !isLocal) {
        return sendJSON(res, 403, { error: "未开启本机临时预览模式" });
      }
      const sessionToken = crypto.randomBytes(32).toString("hex");
      const expiresAt = Date.now() + 2 * 3600_000;
      adminSessions.set(sessionToken, { address: "0xLocalPreview0000000000000000000000000001", expiresAt });
      return sendJSON(res, 200, {
        ok: true,
        sessionToken,
        address: "0xLocalPreview0000000000000000000000000001",
        expiresAt,
      });
    }

    if (req.method === "POST" && pathname === "/api/admin/auth/challenge") {
      if (!checkRateLimit(req, res)) return;
      const body = await readBody(req);
      const addr = normAddr(body.address);
      if (!/^0x[0-9a-f]{40}$/.test(addr)) {
        return sendJSON(res, 400, { error: "请输入有效的 BSC 钱包地址" });
      }
      if (ADMIN_WALLETS.size === 0) {
        return sendJSON(res, 403, {
          error: "服务端尚未配置管理员钱包白名单（请启动时设置环境变量 ADMIN_WALLETS=0x你的钱包地址）",
        });
      }
      if (!ADMIN_WALLETS.has(addr)) {
        recordAuthFailure(req);
        return sendJSON(res, 403, { error: "该钱包不在管理员白名单内，无权进入控制台" });
      }

      const nonce = crypto.randomBytes(16).toString("hex");
      const expiresAt = Date.now() + CHALLENGE_TTL_MS;
      const message = [
        "SuperX AI · 喜羊羊 运营管理控制台登录验证",
        `钱包地址: ${addr}`,
        `随机挑战码: ${nonce}`,
        `时间戳: ${new Date().toISOString()}`,
        "说明: 仅用于管理员身份签名认证，不发起链上交易，不消耗 Gas。",
      ].join("\n");

      adminChallenges.set(addr, { nonce, message, expiresAt });
      return sendJSON(res, 200, { ok: true, address: addr, message, expiresAt });
    }

    if (req.method === "POST" && pathname === "/api/admin/auth/verify") {
      if (!checkRateLimit(req, res)) return;
      const body = await readBody(req);
      const addr = normAddr(body.address);
      const signature = String(body.signature || "").trim();

      if (!/^0x[0-9a-f]{40}$/.test(addr) || !signature) {
        return sendJSON(res, 400, { error: "缺少钱包地址或签名数据" });
      }
      if (!ADMIN_WALLETS.has(addr)) {
        recordAuthFailure(req);
        return sendJSON(res, 403, { error: "该钱包不在管理员白名单内" });
      }

      const challenge = adminChallenges.get(addr);
      if (!challenge || challenge.expiresAt <= Date.now()) {
        adminChallenges.delete(addr);
        return sendJSON(res, 401, { error: "签名挑战已过期，请重新点击连接签名" });
      }

      let recovered = "";
      try {
        recovered = normAddr(verifyPersonalMessage(challenge.message, signature));
      } catch {
        recordAuthFailure(req);
        return sendJSON(res, 401, { error: "钱包签名格式无效或验签失败" });
      }

      // 一次性挑战码，用完即销毁防止重放
      adminChallenges.delete(addr);

      if (recovered !== addr) {
        recordAuthFailure(req);
        return sendJSON(res, 401, { error: "签名地址与当前钱包不匹配，拒绝登录" });
      }

      clearAuthFailure(req);
      const sessionToken = crypto.randomBytes(32).toString("hex");
      const expiresAt = Date.now() + SESSION_TTL_MS;
      adminSessions.set(sessionToken, { address: addr, expiresAt });

      return sendJSON(res, 200, { ok: true, sessionToken, address: addr, expiresAt });
    }

    if (req.method === "POST" && pathname === "/api/admin/auth/logout") {
      const sessionToken = String(req.headers["x-admin-session"] || "").trim();
      if (sessionToken) adminSessions.delete(sessionToken);
      return sendJSON(res, 200, { ok: true });
    }

    // ==================== 常规运营管理端 API（/admin 独立鉴权，仅公开合规参数） ====================
    if (req.method === "GET" && pathname === "/api/admin/dashboard") {
      if (!requireAdmin(req, res)) return;
      const ov = buildOverviewData();
      const lb = buildLeaderboard(store.state, null);
      return sendJSON(res, 200, {
        ...ov,
        config: store.state.config,
        rankPool: lb.rankPool,
        rankRewardHistory: (store.state.rankRewardHistory || []).slice(0, 15),
        settlementLogs: store.state.settlementLogs.slice(0, 30),
        recentClaims: store.state.claims.slice(0, 30),
        signerAddress: signer.address,
      });
    }

    if (req.method === "PUT" && pathname === "/api/admin/config") {
      if (!requireAdmin(req, res)) return;
      const patch = await readBody(req);
      const cfg = store.state.config;

      if (patch.compute) {
        if (patch.compute.splitBps) {
          const b = patch.compute.splitBps;
          const sum = Number(b.buybackBurn) + Number(b.treasury) + Number(b.lpPool) + Number(b.teamPool) + Number(b.referral);
          if (sum !== 10000) {
            return sendJSON(res, 400, { error: `入场资金 5 项分流比例之和必须等于 100% (10000 bps)，当前为 ${sum}` });
          }
          cfg.compute.splitBps = {
            buybackBurn: Number(b.buybackBurn),
            treasury: Number(b.treasury),
            lpPool: Number(b.lpPool),
            teamPool: Number(b.teamPool),
            referral: Number(b.referral),
          };
        }
        for (const k of [
          "minDepositUSDT",
          "promoUnlockUSDT",
          "minClaimUSDT",
          "dailyGlobalDepositLimitUSDT",
          "dailyUserDepositLimitUSDT",
          "outMultiplier",
          "dailyStaticRate",
          "dynamicCapRatio",
          "releaseIntervalHours",
        ]) {
          if (patch.compute[k] !== undefined) cfg.compute[k] = Math.max(0, Number(patch.compute[k]));
        }
        if (Array.isArray(patch.compute.levels) && patch.compute.levels.length === 6) {
          const maxDiff = Number(patch.compute.levels[5].diffRate);
          const sameSum = patch.compute.levels.reduce((a, l) => a + Number(l.sameLevelPoolRate || 0), 0);
          if (maxDiff + sameSum > cfg.compute.dynamicCapRatio + 1e-6) {
            return sendJSON(res, 400, { error: "V6 极差与平级奖之和超过动态总封顶比例，请调整参数避免穿仓" });
          }
          cfg.compute.levels = patch.compute.levels.map((l, i) => ({
            level: i + 1,
            name: `V${i + 1}`,
            minSmallZoneUSDT: Number(l.minSmallZoneUSDT),
            diffRate: Number(l.diffRate),
            sameLevelPoolRate: Number(l.sameLevelPoolRate || 0),
          }));
        }
      }

      if (patch.lp) {
        for (const k of [
          "minDepositUSDT",
          "eligibleHours",
          "dailyDistributeRatio",
          "settleHourUTC8",
          "directReferralRatio",
          "dailyGlobalDepositLimitUSDT",
          "dailyUserDepositLimitUSDT",
        ]) {
          if (patch.lp[k] !== undefined) cfg.lp[k] = Math.max(0, Number(patch.lp[k]));
        }
        if (Array.isArray(patch.lp.excludedAddresses)) {
          cfg.lp.excludedAddresses = patch.lp.excludedAddresses.map(normAddr).filter(Boolean);
        }
      }

      if (patch.leaderboard) {
        if (patch.leaderboard.enabled !== undefined) cfg.leaderboard.enabled = Boolean(patch.leaderboard.enabled);
        if (patch.leaderboard.topLimit !== undefined) cfg.leaderboard.topLimit = Number(patch.leaderboard.topLimit);
        if (Array.isArray(patch.leaderboard.excludedAddresses)) {
          cfg.leaderboard.excludedAddresses = patch.leaderboard.excludedAddresses.map(normAddr).filter(Boolean);
        }
        if (patch.leaderboard.pool) {
          if (!cfg.leaderboard.pool) {
            cfg.leaderboard.pool = {
              enabled: true,
              period: "DAILY",
              distributeRatio: 0.5,
              minQualifyUSDT: 2000,
              rewardShares: [30, 20, 15, 7.5, 7.5, 4, 4, 4, 4, 4],
            };
          }
          const p = patch.leaderboard.pool;
          if (p.enabled !== undefined) cfg.leaderboard.pool.enabled = Boolean(p.enabled);
          if (p.period === "DAILY" || p.period === "WEEKLY") cfg.leaderboard.pool.period = p.period;
          if (p.distributeRatio !== undefined) {
            const ratio = Number(p.distributeRatio);
            if (!(ratio > 0 && ratio <= 1)) {
              return sendJSON(res, 400, { error: "8% 奖池每期瓜分比例必须在 0.05 ~ 1.0 之间" });
            }
            cfg.leaderboard.pool.distributeRatio = ratio;
          }
          if (p.minQualifyUSDT !== undefined) {
            cfg.leaderboard.pool.minQualifyUSDT = Math.max(0, Number(p.minQualifyUSDT));
          }
          if (Array.isArray(p.rewardShares)) {
            const shares = p.rewardShares.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0);
            const sum = Math.round(shares.reduce((a, b) => a + b, 0) * 100) / 100;
            if (shares.length === 0 || Math.abs(sum - 100) > 0.01) {
              return sendJSON(res, 400, { error: `获奖名次梯度比例之和必须等于 100%，当前为 ${sum}%` });
            }
            cfg.leaderboard.pool.rewardShares = shares;
          }
        }
      }

      if (patch.contracts) {
        Object.assign(cfg.contracts, patch.contracts);
      }
      if (patch.market) {
        for (const k of Object.keys(patch.market)) {
          cfg.market[k] = Number(patch.market[k]);
        }
      }
      if (patch.links) {
        Object.assign(cfg.links, patch.links);
      }

      store.save();
      return sendJSON(res, 200, { ok: true, config: cfg });
    }

    if (req.method === "POST" && pathname === "/api/admin/settle/compute") {
      if (!requireAdmin(req, res)) return;
      const { forceOneCycle = true } = await readBody(req);
      const result = runComputeRollingRelease(store.state, { forceOneCycle: Boolean(forceOneCycle) });
      store.save();
      return sendJSON(res, 200, { ok: true, result });
    }

    if (req.method === "POST" && pathname === "/api/admin/settle/lp") {
      if (!requireAdmin(req, res)) return;
      const result = runDailyLPRolloverSettlement(store.state);
      store.save();
      return sendJSON(res, 200, { ok: true, result });
    }

    if (req.method === "POST" && pathname === "/api/admin/settle/rank-pool") {
      if (!requireAdmin(req, res)) return;
      const result = runRankPoolSettlement(store.state);
      store.save();
      return sendJSON(res, 200, { ok: true, result });
    }

    if (req.method === "POST" && pathname === "/api/admin/reset") {
      if (!requireAdmin(req, res)) return;
      const { mode = "demo" } = await readBody(req);
      const next = mode === "empty" ? createEmptyState() : createDemoSeedState();
      store.save(next);
      return sendJSON(res, 200, { ok: true, mode });
    }

    // ==================== 静态前端与隐藏管理端托管 ====================
    // 禁止直接通过 /admin.html 绕过自定义 ADMIN_PATH 探测
    if (pathname === "/admin.html") {
      return sendJSON(res, 404, { error: "Not Found" });
    }
    let filePath = pathname === "/" ? "/index.html" : pathname === ADMIN_PATH ? "/admin.html" : pathname;
    const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
    const absPath = path.join(FRONTEND_DIR, safePath);

    if (absPath.startsWith(FRONTEND_DIR) && fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(absPath).pipe(res);
      return;
    }

    sendJSON(res, 404, { error: "Not Found" });
  } catch (err) {
    sendJSON(res, 400, { error: err.message || "请求处理异常" });
  }
});

// 1. 后台每 30 秒自动执行：按秒实时算力累计 + 每日 UTC+8 00:00 LP 50% 滚存分红 + 8% 龙虎榜周期换日自动归档开奖
setInterval(() => {
  try {
    const now = Date.now();
    let dirty = false;

    const acc = accrueComputeRealtime(store.state, { now, minElapsedMs: 10_000 });
    if (acc.ordersAccrued > 0) dirty = true;

    // 每日 UTC+8 到达配置的结算整点（默认 00:00）后自动执行当日 LP 50% 滚存分红（每天仅执行一次）
    const settleHour = Number(store.state.config.lp.settleHourUTC8 ?? 0);
    const localNow = new Date(now + 8 * 3600_000);
    const todayKey = getUTC8DateKey(now);
    if (localNow.getUTCHours() >= settleHour && store.state.lastAutoLPSettleDateUTC8 !== todayKey) {
      store.state.lastAutoLPSettleDateUTC8 = todayKey;
      if (store.state.pools.lpDividendPoolUSDT > 0) {
        runDailyLPRolloverSettlement(store.state, { now });
      }
      dirty = true;
    }

    // 8% 荣耀冲榜奖池：当切换至新冲刺周期时，自动对上一期归档开奖
    const poolCfg = store.state.config.leaderboard?.pool;
    if (poolCfg && poolCfg.enabled !== false) {
      const curWin = getRankPeriodWindow(poolCfg.period || "DAILY", now);
      if (store.state.lastAutoRankPeriodKey && store.state.lastAutoRankPeriodKey !== curWin.periodKey) {
        runRankPoolSettlement(store.state, { now: curWin.startAt - 1000 });
        store.state.lastAutoRankPeriodKey = curWin.periodKey;
        dirty = true;
      } else if (!store.state.lastAutoRankPeriodKey) {
        store.state.lastAutoRankPeriodKey = curWin.periodKey;
        dirty = true;
      }
    }

    if (dirty) store.save();
  } catch {
    // 忽略定时任务瞬时异常
  }
}, 30_000).unref();

// 2. 后台每 30 秒自动同步 BSC 链上实时币价、黑洞销毁总量与金库矿池可发余量（仅在已配置真实合约地址时生效）
setInterval(async () => {
  try {
    const res = await syncOnChainMetrics(store.state);
    if (res.synced) store.save();
  } catch {
    // 忽略单次 RPC 抖动
  }
}, 30_000).unref();

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "127.0.0.1" : HOST;
  console.log(`SuperX AI · 喜羊羊 DApp 服务已启动 (${HOST}:${PORT}):`);
  console.log(`  - 手机端 DApp: http://${displayHost}:${PORT}/`);
  console.log(`  - 管理端入口 : http://${displayHost}:${PORT}${ADMIN_PATH} (管理员白名单数量: ${ADMIN_WALLETS.size})`);
});
