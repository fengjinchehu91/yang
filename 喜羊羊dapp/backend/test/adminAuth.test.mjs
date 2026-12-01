import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let ethers;
try {
  ethers = require("ethers");
} catch {
  ethers = require(path.resolve(__dirname, "../../../node_modules/ethers"));
}

const SERVER_PATH = path.resolve(__dirname, "../src/server.mjs");

async function waitForServer(baseUrl, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${baseUrl}/api/admin/auth/status`);
      if (r.ok) return;
    } catch {
      // wait
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error("Test server failed to start");
}

test("管理员钱包签名登录 + 隐藏入口 + 防重放完整链路", async (t) => {
  const adminWallet = ethers.Wallet.createRandom();
  const hackerWallet = ethers.Wallet.createRandom();
  const port = 3399;
  const secretPath = "/ops-xiyangyang-9f3a";
  const baseUrl = `http://127.0.0.1:${port}`;

  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(port),
      ADMIN_PATH: secretPath,
      ADMIN_WALLETS: adminWallet.address,
      ADMIN_TOKEN: "",
      DATA_PATH: `/tmp/superx-auth-test-${Date.now()}.json`,
    },
    stdio: "pipe",
  });

  t.after(() => {
    child.kill("SIGTERM");
  });

  await waitForServer(baseUrl);

  // 1. 隐藏入口检查：/admin 与 /admin.html 返回 404，自定义私密路径返回 200
  const rDefaultAdmin = await fetch(`${baseUrl}/admin`);
  assert.equal(rDefaultAdmin.status, 404);
  const rRawHtml = await fetch(`${baseUrl}/admin.html`);
  assert.equal(rRawHtml.status, 404);
  const rSecret = await fetch(`${baseUrl}${secretPath}`);
  assert.equal(rSecret.status, 200);

  // 2. 无鉴权或旧默认密钥访问管理接口 -> 401
  const rNoAuth = await fetch(`${baseUrl}/api/admin/dashboard`);
  assert.equal(rNoAuth.status, 401);
  const rOldToken = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { "X-Admin-Token": "superx-admin-2026" },
  });
  assert.equal(rOldToken.status, 401);

  // 3. 非白名单钱包申请 challenge -> 403
  const rHackerCh = await fetch(`${baseUrl}/api/admin/auth/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: hackerWallet.address }),
  });
  assert.equal(rHackerCh.status, 403);

  // 4. 白名单管理员钱包申请 challenge
  const rCh = await fetch(`${baseUrl}/api/admin/auth/challenge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: adminWallet.address }),
  });
  assert.equal(rCh.status, 200);
  const chData = await rCh.json();
  assert.ok(chData.message.includes(adminWallet.address.toLowerCase()));

  // 5. 错误签名者签名同一挑战 -> 401
  const badSig = await hackerWallet.signMessage(chData.message);
  const rBadVerify = await fetch(`${baseUrl}/api/admin/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: adminWallet.address, signature: badSig }),
  });
  assert.equal(rBadVerify.status, 401);

  // 6. 重新申请 challenge 并由真实管理员钱包签名 -> 登录成功
  const chData2 = await (
    await fetch(`${baseUrl}/api/admin/auth/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: adminWallet.address }),
    })
  ).json();
  const goodSig = await adminWallet.signMessage(chData2.message);
  const rVerify = await fetch(`${baseUrl}/api/admin/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: adminWallet.address, signature: goodSig }),
  });
  assert.equal(rVerify.status, 200);
  const vfData = await rVerify.json();
  assert.ok(vfData.sessionToken && vfData.sessionToken.length >= 64);

  // 7. 同签名重放 -> 401（一次性 nonce 已销毁）
  const rReplay = await fetch(`${baseUrl}/api/admin/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: adminWallet.address, signature: goodSig }),
  });
  assert.equal(rReplay.status, 401);

  // 8. 携带 sessionToken 访问管理接口 -> 200，并热设置每日算力与 LP 限额
  const rDash = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { "X-Admin-Session": vfData.sessionToken },
  });
  assert.equal(rDash.status, 200);

  const rSetLimit = await fetch(`${baseUrl}/api/admin/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Admin-Session": vfData.sessionToken },
    body: JSON.stringify({
      compute: { dailyGlobalDepositLimitUSDT: 500, dailyUserDepositLimitUSDT: 300 },
      lp: { dailyGlobalDepositLimitUSDT: 400, dailyUserDepositLimitUSDT: 250 },
    }),
  });
  assert.equal(rSetLimit.status, 200);

  // 8.1 算力单地址超额 (350 > 300) 被拦截，合规 (250 <= 300) 成功
  const testUser = "0x7a9f000000000000000000000000000000009f2e";
  const rCmpOver = await fetch(`${baseUrl}/api/compute/deposit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: testUser, amountUSDT: 350 }),
  });
  assert.equal(rCmpOver.status, 400);

  const rCmpOk = await fetch(`${baseUrl}/api/compute/deposit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: testUser, amountUSDT: 250 }),
  });
  assert.equal(rCmpOk.status, 200);

  // 8.2 LP USDT 一键组池超额 (300 > 250) 被拦截，合规 (200 <= 250) 成功且返回 zap 明细
  const rLpOver = await fetch(`${baseUrl}/api/lp/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: testUser, amountUSDT: 300 }),
  });
  assert.equal(rLpOver.status, 400);

  const rLpOk = await fetch(`${baseUrl}/api/lp/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: testUser, amountUSDT: 200 }),
  });
  assert.equal(rLpOk.status, 200);
  const lpData = await rLpOk.json();
  assert.ok(lpData.zap && lpData.zap.tokenBought > 0 && lpData.zap.bnbSwapped > 0 && lpData.zap.lpMinted > 0);

  // 8.3 自定义排行榜昵称与头像并验证在龙虎榜返回
  const rProf = await fetch(`${baseUrl}/api/user/profile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: testUser, nickname: "新加坡喜羊羊王", avatar: "/assets/sheep_hero.jpg" }),
  });
  assert.equal(rProf.status, 200);
  const lbRes = await (await fetch(`${baseUrl}/api/leaderboard?address=${testUser}`)).json();
  const meInBoard = lbRes.smallZone.items.find((x) => x.address === testUser);
  assert.ok(meInBoard && meInBoard.nickname === "新加坡喜羊羊王" && meInBoard.avatar === "/assets/sheep_hero.jpg");

  // 8.4 热更新 8% 荣耀冲榜奖池参数（先测比例和 != 100 被拦截，再测合法配置 + 手动开奖归档）
  const rBadPool = await fetch(`${baseUrl}/api/admin/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Admin-Session": vfData.sessionToken },
    body: JSON.stringify({
      leaderboard: { pool: { rewardShares: [50, 30] } },
    }),
  });
  assert.equal(rBadPool.status, 400);

  const rGoodPool = await fetch(`${baseUrl}/api/admin/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Admin-Session": vfData.sessionToken },
    body: JSON.stringify({
      leaderboard: {
        pool: {
          period: "WEEKLY",
          distributeRatio: 0.4,
          minQualifyUSDT: 1000,
          rewardShares: [40, 25, 15, 10, 10],
        },
      },
    }),
  });
  assert.equal(rGoodPool.status, 200);

  const lbPoolRes = await (await fetch(`${baseUrl}/api/leaderboard?address=${testUser}`)).json();
  assert.equal(lbPoolRes.rankPool.period, "WEEKLY");
  assert.equal(lbPoolRes.rankPool.winnerCount, 5);
  assert.ok(lbPoolRes.rankPool.poolTotalUSDT > 0 && lbPoolRes.rankPool.distributeUSDT > 0);

  const rSettleRank = await fetch(`${baseUrl}/api/admin/settle/rank-pool`, {
    method: "POST",
    headers: { "X-Admin-Session": vfData.sessionToken },
  });
  assert.equal(rSettleRank.status, 200);
  const settleRankData = await rSettleRank.json();
  assert.ok(settleRankData.result && settleRankData.result.batchId.startsWith("RANK-"));

  // 8.5 验证 /api/user 返回每秒实时产矿速率（realtimeNetPerSecUSDT > 0）
  const userProfRes = await (await fetch(`${baseUrl}/api/user?address=${testUser}`)).json();
  assert.ok(userProfRes.compute.realtimeNetPerSecUSDT > 0 && userProfRes.compute.realtimeGrossPerSecUSDT > 0);

  // 9. 退出登录后 session 立即失效 -> 401
  await fetch(`${baseUrl}/api/admin/auth/logout`, {
    method: "POST",
    headers: { "X-Admin-Session": vfData.sessionToken },
  });
  const rAfterLogout = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { "X-Admin-Session": vfData.sessionToken },
  });
  assert.equal(rAfterLogout.status, 401);
});
