#!/usr/bin/env node
/**
 * 服务端独立 CLI 运维工具（仅本机/服务器 SSH 超级管理员使用，不暴露任何 Web/API 入口）
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StateStore, normAddr } from "./store.mjs";
import { ensureUserRecord, buildNetworkSnapshot } from "./engine/referralTree.mjs";
import { getUserLPSummary } from "./engine/lpEngine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = process.env.DATA_PATH || path.resolve(__dirname, "../data/state.json");
const store = new StateStore(DATA_PATH, { seedDemo: true });

function parseArgs(argv) {
  const cmd = argv[2];
  const flags = {};
  for (let i = 3; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
      flags[k] = v;
    }
  }
  return { cmd, flags };
}

const { cmd, flags } = parseArgs(process.argv);
const s = store.state;

if (cmd === "grant-compute") {
  const addr = normAddr(flags.address);
  const amount = Number(flags.amount || 0);
  if (!addr || amount <= 0) throw new Error("请提供 --address 与 --amount");

  ensureUserRecord(s, addr, flags.referrer || null);
  const multiplier = Number(flags.multiplier || s.config.compute.outMultiplier);
  const customDailyRate = flags.dailyRate ? Number(flags.dailyRate) : null;
  const countsForPromo = flags.promo !== "false";
  const countsForTeam = flags.team !== "false";

  const order = {
    orderId: s.nextOrderId++,
    user: addr,
    principalUSDT: amount,
    maxOutUSDT: Math.round(amount * multiplier * 1e6) / 1e6,
    earnedUSDT: 0,
    staticEarnedUSDT: 0,
    dynamicEarnedUSDT: 0,
    status: "ACTIVE",
    createdAt: Date.now(),
    lastReleasedAt: Date.now(),
    releaseCount: 0,
    outMultiplier: multiplier,
    customDailyRate,
    countsForPromo,
    countsForTeam,
    source: "CLI_GRANT",
  };
  s.orders.push(order);
  store.save();
  console.log("已生效算力配置:", JSON.stringify(order, null, 2));
} else if (cmd === "revoke-compute") {
  const orderId = Number(flags.orderId);
  const ord = s.orders.find((o) => o.orderId === orderId);
  if (!ord) throw new Error(`未找到订单 #${orderId}`);
  ord.status = "OUT";
  store.save();
  console.log(`订单 #${orderId} 已终止`);
} else if (cmd === "grant-lp") {
  const addr = normAddr(flags.address);
  const weight = Number(flags.weight || 0);
  if (!addr) throw new Error("请提供 --address 与 --weight");
  const u = ensureUserRecord(s, addr, flags.referrer || null);
  u.lpBonusWeight = weight;
  if (flags.exempt24h !== "false") u.lpExempt24h = true;
  store.save();
  console.log("已生效 LP 分红权重:", JSON.stringify(getUserLPSummary(s, addr), null, 2));
} else if (cmd === "set-level") {
  const addr = normAddr(flags.address);
  const level = Number(flags.level || 0);
  if (!addr || level < 0 || level > 6) throw new Error("请提供 --address 与 --level (0~6)");
  const u = ensureUserRecord(s, addr, flags.referrer || null);
  u.guaranteedLevel = level;
  store.save();
  const snap = buildNetworkSnapshot(s);
  console.log("已生效等级配置:", JSON.stringify(snap.metrics.get(addr), null, 2));
} else if (cmd === "inspect") {
  const addr = normAddr(flags.address);
  const snap = buildNetworkSnapshot(s);
  console.log(JSON.stringify({
    user: s.users[addr] || null,
    network: snap.metrics.get(addr) || null,
    lp: getUserLPSummary(s, addr),
    orders: s.orders.filter((o) => o.user === addr),
  }, null, 2));
} else {
  console.log("用法:");
  console.log("  node src/ops-cli.mjs grant-compute --address 0x... --amount 2000 [--multiplier 3] [--dailyRate 0.01] [--promo true] [--team true]");
  console.log("  node src/ops-cli.mjs revoke-compute --orderId 10");
  console.log("  node src/ops-cli.mjs grant-lp --address 0x... --weight 500 [--exempt24h true]");
  console.log("  node src/ops-cli.mjs set-level --address 0x... --level 4");
  console.log("  node src/ops-cli.mjs inspect --address 0x...");
}
