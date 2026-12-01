const DEMO_WALLET = "0x7a9f000000000000000000000000000000009f2e";

const I18N = {
  "zh-CN": {
    code: "简",
    brandSub: "SINGAPORE COMPUTE",
    sgBacked: "SuperX AI · 新加坡资方领投",
    globalTVL: "全网算力协议总入金 (USDT)",
    activeCompute: "全网有效在投算力",
    tokenPrice: "喜羊羊实时币价",
    lpPoolBal: "LP 滚存分红池",
    lpEstApr: "LP 预估年化",
    flywheelTitle: "通缩双飞轮 · 60% 销毁 & 10 BNB 拉盘",
    butterflyTag: "2%税 · 10 BNB拉盘",
    buybackProg: "10 BNB 自动拉盘沉淀进度",
    protocolBurn: "协议 60% 销毁",
    deadTotal: "黑洞总销毁",
    poolDepth: "薄饼底池深度",
    entryComputeTitle: "算力 3 倍金本位",
    entryComputeDesc: "200 U 起投 · 日化 1% 300天出局 · 4% 直推 USDT 秒到",
    entryLPTitle: "零托管 LP 滚存",
    entryLPDesc: "LP 自持在钱包 · 薄饼随时可撤 · 每日分 8% 池子 50% USDT",
    honorTop3: "全网业绩龙虎榜 · TOP 3",
    viewAllRank: "查看完整榜单 ›",
    computeTitle: "算力 3 倍出局仪表盘",
    capProgress: "静动合一 3 倍金本位出局进度",
    myActivePrincipal: "有效在投本金",
    myEarned: "累计已产 (U)",
    myRemaining: "剩余出局额度",
    claimableCompute: "待领算力金本位收益",
    zeroFee: "0% 手续费",
    realtimeQuote: "(领取瞬间实时价折算)",
    claimNow: "一键领取",
    instantRefStat: "4% 直推已秒到钱包 (USDT)",
    dynamicStat: "累计静/动产出 (U)",
    deployCompute: "部署算力节点 (USDT 入场)",
    refLabel: "推荐人",
    confirmDeposit: "立即激活算力节点",
    myOrdersTitle: "我的独立算力订单（每满 24h 滚释 1%）",
    lpSelfCustody: "✓ 零托管 · 钱包自持 · 薄饼/驴Swap 随时可见可撤",
    lpRolloverPool: "当前 LP 滚存分红池 (USDT)",
    tonightPayout: "今晚 00:00 发放 50%:",
    lpCountdown: "距 00:00 结算",
    myEligibleLP: "满 24h 有效 LP",
    myLPShare: "个人有效占比",
    lpPendingTitle: "待领 LP 分红 & 10% 无门槛直推 (USDT)",
    no3xCap: "不占 3x 额度",
    claimUSDT: "领 USDT",
    lpSelfTotal: "累计 LP 持仓分红",
    lpRefTotal: "累计 LP 10% 直推",
    lpOneClickTitle: "USDT 一键买币组 LP（自动建池）",
    lpHint: "只需输入 USDT，合约自动 50% 买进喜羊羊 + 50% 换成 BNB 并一键组建官方 PancakeSwap V2 LP 直打入您钱包（非托管），满 24h 自动享每日 50% 滚存 USDT 分红。",
    lpZapBuyToken: "50% 自动买喜羊羊",
    lpZapBuyBNB: "50% 自动换 BNB",
    lpZapEstLP: "预计直发 LP",
    btnAddLP: "USDT 一键组 LP",
    btnRemoveLP: "赎回",
    segHonor: "🏆 全网业绩龙虎榜",
    segTeam: "👑 我的 V1~V6 团队",
    lbSmallZone: "小区业绩榜",
    lbToday: "今日冲刺榜",
    lbLP: "LP 排行榜",
    myCurrentLevel: "我的当前实时等级",
    makePoster: "分享海报",
    smallZoneVol: "小区有效业绩",
    bigZoneVol: "最大区(剔除)",
    directCount: "直推人数",
    inviteLinkTitle: "全站专属邀请链接（算力 + LP 共用）",
    copy: "复制",
    levelTableTitle: "V1 ~ V6 极差与按档 2% 平分体系",
    assetsTitle: "钱包账本 & 链上安全披露",
    totalClaimedToken: "累计已领喜羊羊",
    totalClaimedUSDT: "累计已领 LP USDT",
    securityHighlights: "协议核心安全承诺",
    ecoLinks: "SuperX AI 生态与链上查验",
    navHome: "总览",
    navCompute: "算力3x",
    navLP: "LP滚存",
    navHonor: "龙虎榜",
    navAssets: "资产",
  },
  "zh-TW": {
    code: "繁",
    brandSub: "SINGAPORE COMPUTE",
    sgBacked: "SuperX AI · 新加坡資方領投",
    globalTVL: "全網算力協議總入金 (USDT)",
    activeCompute: "全網有效在投算力",
    tokenPrice: "喜羊羊實時幣價",
    lpPoolBal: "LP 滾存分紅池",
    lpEstApr: "LP 預估年化",
    flywheelTitle: "通縮雙飛輪 · 60% 銷毀 & 10 BNB 拉盤",
    butterflyTag: "2%稅 · 10 BNB拉盤",
    buybackProg: "10 BNB 自動拉盤沉澱進度",
    protocolBurn: "協議 60% 銷毀",
    deadTotal: "黑洞總銷毀",
    poolDepth: "薄餅底池深度",
    entryComputeTitle: "算力 3 倍金本位",
    entryComputeDesc: "200 U 起投 · 日化 1% 300天出局 · 4% 直推 USDT 秒到",
    entryLPTitle: "零託管 LP 滾存",
    entryLPDesc: "LP 自持在錢包 · 薄餅隨時可撤 · 每日分 8% 池子 50% USDT",
    honorTop3: "全網業績龍虎榜 · TOP 3",
    viewAllRank: "查看完整榜單 ›",
    computeTitle: "算力 3 倍出局儀表盤",
    capProgress: "靜動合一 3 倍金本位出局進度",
    myActivePrincipal: "有效在投本金",
    myEarned: "累計已產 (U)",
    myRemaining: "剩餘出局額度",
    claimableCompute: "待領算力金本位收益",
    zeroFee: "0% 手續費",
    realtimeQuote: "(領取瞬間實時價折算)",
    claimNow: "一鍵領取",
    instantRefStat: "4% 直推已秒到錢包 (USDT)",
    dynamicStat: "累計靜/動產出 (U)",
    deployCompute: "部署算力節點 (USDT 入場)",
    refLabel: "推薦人",
    confirmDeposit: "立即激活算力節點",
    myOrdersTitle: "我的獨立算力訂單（每滿 24h 滾釋 1%）",
    lpSelfCustody: "✓ 零託管 · 錢包自持 · 薄餅/驢Swap 隨時可見可撤",
    lpRolloverPool: "當前 LP 滾存分紅池 (USDT)",
    tonightPayout: "今晚 00:00 發放 50%:",
    lpCountdown: "距 00:00 結算",
    myEligibleLP: "滿 24h 有效 LP",
    myLPShare: "個人有效佔比",
    lpPendingTitle: "待領 LP 分紅 & 10% 無門檻直推 (USDT)",
    no3xCap: "不佔 3x 額度",
    claimUSDT: "領 USDT",
    lpSelfTotal: "累計 LP 持倉分紅",
    lpRefTotal: "累計 LP 10% 直推",
    lpOneClickTitle: "站內一鍵 喜羊羊 + BNB 加/拆 LP",
    lpHint: "一鍵組好的官方 PancakeSwap V2 LP 直接打入您自己錢包（非託管），滿 24 小時自動參與每日 00:00 的 50% 滾存 USDT 分紅，隨時可在本站或薄餅/驢Swap 贖回。",
    btnAddLP: "一鍵加 LP 到錢包",
    btnRemoveLP: "贖回/拆回 50% LP",
    segHonor: "🏆 全網業績龍虎榜",
    segTeam: "👑 我的 V1~V6 團隊",
    lbSmallZone: "小區業績榜",
    lbToday: "今日衝刺榜",
    lbLP: "LP 守護榜",
    myCurrentLevel: "我的當前實時等級",
    makePoster: "分享海報",
    smallZoneVol: "小區有效業績",
    bigZoneVol: "最大區(剔除)",
    directCount: "直推人數",
    inviteLinkTitle: "全站專屬邀請連結（算力 + LP 共用）",
    copy: "複製",
    levelTableTitle: "V1 ~ V6 極差與按檔 2% 平分體系",
    assetsTitle: "錢包帳本 & 鏈上安全披露",
    totalClaimedToken: "累計已領喜羊羊",
    totalClaimedUSDT: "累計已領 LP USDT",
    securityHighlights: "協議核心安全承諾",
    ecoLinks: "SuperX AI 生態與鏈上查驗",
    navHome: "總覽",
    navCompute: "算力3x",
    navLP: "LP滾存",
    navHonor: "龍虎榜",
    navAssets: "資產",
  },
  en: {
    code: "EN",
    brandSub: "SINGAPORE COMPUTE",
    sgBacked: "SuperX AI · Singapore Capital Backed",
    globalTVL: "Global Compute Protocol TVL (USDT)",
    activeCompute: "Active Global Hashrate",
    tokenPrice: "喜羊羊 Live Price",
    lpPoolBal: "LP Rollover Vault",
    lpEstApr: "Est. LP APR",
    flywheelTitle: "Deflation Engine · 60% Burn & 10 BNB Buyback",
    butterflyTag: "2% Tax · 10 BNB Buyback",
    buybackProg: "10 BNB Auto-Buyback Progress",
    protocolBurn: "Protocol 60% Burn",
    deadTotal: "Total Dead Burn",
    poolDepth: "Pancake Liquidity",
    entryComputeTitle: "3x Compute Mining",
    entryComputeDesc: "From 200 U · 1%/day 300D Cap · 4% Instant USDT",
    entryLPTitle: "Self-Custody LP",
    entryLPDesc: "LP stays in your wallet · 50% Daily USDT Rollover",
    honorTop3: "Global Honor Board · TOP 3",
    viewAllRank: "Full Board ›",
    computeTitle: "3x Compute Out-Cap Gauge",
    capProgress: "Unified Static + Dynamic 3x Cap",
    myActivePrincipal: "Active Principal",
    myEarned: "Total Earned (U)",
    myRemaining: "Remaining Cap",
    claimableCompute: "Claimable Compute Yield (USD)",
    zeroFee: "0% Fee",
    realtimeQuote: "(Live PancakeSwap Quote)",
    claimNow: "Claim Now",
    instantRefStat: "4% Instant Ref Paid (USDT)",
    dynamicStat: "Static / Dynamic (U)",
    deployCompute: "Deploy Compute Node (USDT)",
    refLabel: "Referrer",
    confirmDeposit: "Activate Compute Node",
    myOrdersTitle: "Independent Compute Orders (24h Rolling 1%)",
    lpSelfCustody: "✓ Non-Custodial · Self-Held LP · Visible on PancakeSwap",
    lpRolloverPool: "Current LP Rollover Pool (USDT)",
    tonightPayout: "00:00 UTC+8 50% Payout:",
    lpCountdown: "Next Settlement",
    myEligibleLP: "24h Eligible LP",
    myLPShare: "Pool Share",
    lpPendingTitle: "Claimable LP Yield & 10% Ref (USDT)",
    no3xCap: "Outside 3x Cap",
    claimUSDT: "Claim USDT",
    lpSelfTotal: "LP Holder Dividends",
    lpRefTotal: "10% LP Direct Ref",
    lpOneClickTitle: "One-Click USDT Auto-Buy & Add LP",
    lpHint: "Enter USDT only: the router automatically buys 50% 喜羊羊 + swaps 50% BNB and mints official PancakeSwap V2 LP directly to your wallet (non-custodial).",
    lpZapBuyToken: "50% Auto-Buy 喜羊羊",
    lpZapBuyBNB: "50% Auto-Swap BNB",
    lpZapEstLP: "Est. LP to Wallet",
    btnAddLP: "Zap USDT to LP",
    btnRemoveLP: "Redeem",
    segHonor: "🏆 Honor Board",
    segTeam: "👑 V1–V6 Network",
    lbSmallZone: "Small-Zone",
    lbToday: "Today Sprint",
    lbLP: "LP Guardians",
    myCurrentLevel: "Current Live Rank",
    makePoster: "VIP Poster",
    smallZoneVol: "Small-Zone Vol",
    bigZoneVol: "Largest Leg",
    directCount: "Direct Refs",
    inviteLinkTitle: "Universal Referral Link (Compute + LP)",
    copy: "Copy",
    levelTableTitle: "V1–V6 Differential & 2% Peer Split",
    assetsTitle: "Ledger & On-Chain Security Disclosure",
    totalClaimedToken: "Total Claimed 喜羊羊",
    totalClaimedUSDT: "Total Claimed LP USDT",
    securityHighlights: "Institutional Security Architecture",
    ecoLinks: "SuperX AI Ecosystem & Explorer",
    navHome: "Home",
    navCompute: "Compute",
    navLP: "LP Vault",
    navHonor: "Rank",
    navAssets: "Assets",
  },
};

const LANG_ORDER = ["zh-CN", "zh-TW", "en"];

const AppState = {
  lang: "zh-CN",
  wallet: DEMO_WALLET,
  walletLive: false,
  overview: null,
  user: null,
  leaderboard: null,
  activeLbType: "smallZone",
  nextLPSettleAt: 0,
  rankPoolEndAt: 0,
  liveSyncAt: 0,
  draftAvatar: "",
  forceBindGate: new URLSearchParams(window.location.search).get("bind") === "1",
};

const $ = (id) => document.getElementById(id);

function escapeHTML(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const DEFAULT_AVATARS = [
  "/assets/sheep_hero.jpg",
  "/assets/avatar_headband.jpg",
  "/assets/avatar_crown_wink.jpg",
  "/assets/avatar_crown_wave.jpg",
  "/assets/avatar_pixel.jpg",
  "/assets/avatar_paper.jpg",
  "/assets/avatar_cute.jpg",
];

function avatarForItem(it, idx = 0) {
  if (it && it.avatar) return it.avatar;
  const seed = it && it.address ? parseInt(it.address.slice(-2), 16) || idx : idx;
  return DEFAULT_AVATARS[seed % DEFAULT_AVATARS.length];
}

function displayNameForItem(it) {
  if (it && it.nickname) return escapeHTML(it.nickname);
  return it ? it.maskedAddress : "-";
}

function levelPillHTML(level, levelName) {
  const lv = Math.max(0, Math.min(6, Number(level || 0)));
  return `<span class="lv-pill lv-${lv}">${escapeHTML(levelName || `V${lv}`)}</span>`;
}

function fmtUSD(n, digits = 2) {
  const num = Number(n || 0);
  return "$" + num.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtCompact(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(2) + "M";
  if (num >= 1_000) return (num / 1_000).toFixed(1) + "K";
  return num.toFixed(0);
}

function maskAddr(a) {
  if (!a || a.length < 10) return a || "-";
  return a.slice(0, 6) + "..." + a.slice(-4);
}

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "请求失败");
  return data;
}

function applyLang() {
  const dict = I18N[AppState.lang];
  $("btnLang").textContent = dict.code;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
  const target = $(`tab-${tabName}`);
  if (target) target.classList.add("active");
  const navBtn = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
  if (navBtn) navBtn.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function badgeSrc(level) {
  const lv = Math.max(1, Math.min(6, Number(level || 1)));
  return `/assets/badge_v${lv}.jpg`;
}

function updateSplitPreview() {
  const val = Math.max(0, Number($("inputDepositUSDT").value || 0));
  const bps = AppState.overview?.rules?.splitBps || {
    buybackBurn: 6000,
    treasury: 2000,
    lpPool: 800,
    teamPool: 800,
    referral: 400,
  };
  $("spBurn").textContent = fmtUSD((val * bps.buybackBurn) / 10000, 0);
  $("spTreasury").textContent = fmtUSD((val * bps.treasury) / 10000, 0);
  $("spLP").textContent = fmtUSD((val * bps.lpPool) / 10000, 0);
  $("spTeam").textContent = fmtUSD((val * bps.teamPool) / 10000, 0);
  $("spRef").textContent = fmtUSD((val * bps.referral) / 10000, 0);
}

function updateLPZapPreview() {
  const usd = Math.max(0, Number($("inputLPUSDT")?.value || 0));
  const mk = AppState.overview?.market || { tokenPriceUSDT: 0.0684, bnbPriceUSDT: 612.5 };
  const half = usd / 2;
  const estToken = half > 0 ? (half * 0.98) / Math.max(0.000001, mk.tokenPriceUSDT) : 0;
  const estBNB = half > 0 ? half / Math.max(1, mk.bnbPriceUSDT) : 0;
  const estLP = estToken > 0 && estBNB > 0 ? Math.sqrt(estToken * estBNB) : 0;

  if ($("lpEstToken")) {
    $("lpEstToken").innerHTML = `${Math.round(estToken).toLocaleString("en-US")}<small class="unit-sub">喜羊羊</small>`;
  }
  if ($("lpEstBNB")) {
    $("lpEstBNB").innerHTML = `${estBNB.toFixed(3)}<small class="unit-sub">BNB</small>`;
  }
  if ($("lpEstMinted")) {
    $("lpEstMinted").innerHTML = `${estLP.toFixed(2)}<small class="unit-sub">LP</small>`;
  }
}

function renderOverview() {
  const ov = AppState.overview;
  if (!ov) return;
  const st = ov.stats;
  const mk = ov.market;

  $("ovTotalDeposit").textContent = fmtUSD(st.totalDepositedUSDT, 2);
  $("ovActivePrincipal").textContent = fmtUSD(st.totalActivePrincipalUSDT, 0);

  const pct = Math.min(100, (mk.butterflyBuybackPoolBNB / mk.butterflyBuybackTargetBNB) * 100);
  $("ovBuybackText").textContent = `${mk.butterflyBuybackPoolBNB.toFixed(2)} / ${mk.butterflyBuybackTargetBNB.toFixed(2)} BNB`;
  $("ovBuybackBar").style.width = `${pct}%`;

  $("ovProtocolBurn").innerHTML = `${fmtCompact(st.totalProtocolBurnedTokens)}<small class="unit-sub">喜羊羊</small>`;
  $("ovDeadTotal").innerHTML = `${fmtCompact(mk.totalDeadBurnedTokens)}<small class="unit-sub">喜羊羊</small>`;

  $("cmpMinDepTag").textContent = `≥ ${ov.rules.minDepositUSDT} USDT`;
  if ($("lpMinDepTag")) $("lpMinDepTag").textContent = `≥ ${ov.rules.minLPDepositUSDT ?? 200} USDT`;
  AppState.nextLPSettleAt = st.nextLPSettleAt;

  // 每日限额横幅
  const lim = ov.dailyLimits || {};
  const cmpBanner = $("cmpLimitBanner");
  if (cmpBanner) {
    if (lim.computeGlobalLimitUSDT > 0 || lim.computeUserLimitUSDT > 0) {
      const parts = [];
      if (lim.computeGlobalLimitUSDT > 0) {
        parts.push(`全网今日剩余 ${fmtUSD(lim.computeGlobalRemainingUSDT, 0)} / ${fmtUSD(lim.computeGlobalLimitUSDT, 0)}`);
      }
      if (lim.computeUserLimitUSDT > 0) {
        parts.push(`单人每日限 ${fmtUSD(lim.computeUserLimitUSDT, 0)}`);
      }
      cmpBanner.innerHTML = `<span>⏱ 今日算力限额</span><span class="num">${parts.join(" · ")}</span>`;
      cmpBanner.classList.add("show");
    } else {
      cmpBanner.classList.remove("show");
    }
  }
  const lpBanner = $("lpLimitBanner");
  if (lpBanner) {
    if (lim.lpGlobalLimitUSDT > 0 || lim.lpUserLimitUSDT > 0) {
      const parts = [];
      if (lim.lpGlobalLimitUSDT > 0) {
        parts.push(`全网今日剩余 ${fmtUSD(lim.lpGlobalRemainingUSDT, 0)} / ${fmtUSD(lim.lpGlobalLimitUSDT, 0)}`);
      }
      if (lim.lpUserLimitUSDT > 0) {
        parts.push(`单人每日限 ${fmtUSD(lim.lpUserLimitUSDT, 0)}`);
      }
      lpBanner.innerHTML = `<span>⏱ 今日 LP 限额</span><span class="num">${parts.join(" · ")}</span>`;
      lpBanner.classList.add("show");
    } else {
      lpBanner.classList.remove("show");
    }
  }

  // 首页 Top 3 龙虎榜预览（使用自定义头像/昵称 + 金银铜排名标 + 彩色等级胶囊）
  const lb = AppState.leaderboard;
  if (lb && lb.enabled) {
    $("ovLeaderboardCard").style.display = "block";
    const top3 = lb.smallZone.items.slice(0, 3);
    $("ovTop3List").innerHTML = top3
      .map(
        (it, idx) => `
      <div class="lb-row">
        <div class="lb-left">
          <span class="rank-num-badge top-${it.rank}">${it.rank}</span>
          <img class="rank-avatar" src="${avatarForItem(it, idx)}" alt="avatar" />
          <div style="min-width:0">
            <div class="lb-primary">${displayNameForItem(it)} ${levelPillHTML(it.level, it.levelName)}</div>
            <div class="lb-sub num">${it.nickname ? it.maskedAddress + " · " : ""}总算力 ${fmtUSD(it.totalTeamUSDT, 0)}</div>
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div class="lb-val-gold num">${fmtUSD(it.smallZoneUSDT, 0)}</div>
          <div class="lb-sub text-emerald" style="font-weight:700">小区有效业绩</div>
        </div>
      </div>`
      )
      .join("");
  } else if (lb) {
    $("ovLeaderboardCard").style.display = "none";
  }

  // V1~V6 阶梯表（使用彩色等级胶囊，去除黑底方框）
  $("levelLadderList").innerHTML = ov.rules.levels
    .map(
      (lv) => `
    <div class="lb-row">
      <div class="lb-left">
        ${levelPillHTML(lv.level, lv.name)}
        <div>
          <strong class="lb-primary">星级节点 ${lv.name}</strong>
          <div class="lb-sub">小区有效 ≥ ${fmtUSD(lv.minSmallZoneUSDT, 0)}</div>
        </div>
      </div>
      <div style="text-align:right">
        <strong class="num lb-val-emerald">极差 ${(lv.diffRate * 100).toFixed(0)}%</strong>
        <div class="lb-sub text-gold" style="font-weight:700">${lv.sameLevelPoolRate > 0 ? `平级 ${(lv.sameLevelPoolRate * 100).toFixed(0)}% 按档均分` : "—"}</div>
      </div>
    </div>`
    )
    .join("");

  updateLPZapPreview();
}

function renderUser() {
  const u = AppState.user;
  const ov = AppState.overview;
  if (!u || !ov) return;

  $("btnWallet").textContent = (AppState.walletLive ? "● " : "演示 ") + maskAddr(u.address);

  // 算力 3x 弧形仪表盘
  const c = u.compute;
  const mult = Math.min(3, c.activeMultiplier);
  const ratio = Math.min(1, mult / 3);
  const dashTotal = 276.46;
  $("gaugeArcPath").setAttribute("stroke-dashoffset", (dashTotal * (1 - ratio)).toFixed(2));
  $("cmpGaugeMult").innerHTML = `${mult.toFixed(2)}x <small>/ ${ov.rules.outMultiplier.toFixed(2)}x</small>`;

  $("cmpPromoBadge").textContent = c.hasPromoRight ? "✓ 推广已解锁 (≥200U)" : "未解锁推广 (<200U)";
  $("cmpPromoBadge").className = c.hasPromoRight ? "tag tag-emerald" : "tag tag-gold";

  $("cmpPrincipal").textContent = fmtUSD(c.activePrincipalUSDT, 0);
  $("cmpEarned").textContent = fmtUSD(c.activeEarnedUSDT, 2);
  $("cmpRemaining").textContent = fmtUSD(c.activeRemainingUSDT, 2);
  $("cmpPendingUSDT").textContent = fmtUSD(c.pendingComputeUSDT, 4);
  $("cmpPendingTokens").textContent = Number(c.pendingComputeTokens).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const netRateSec = Number(c.realtimeNetPerSecUSDT || 0);
  if ($("cmpRateHint")) {
    $("cmpRateHint").textContent =
      netRateSec > 0
        ? `实时产矿速率：+$${netRateSec.toFixed(5)} / 秒 · 满 ${ov.rules.minClaimUSDT} U 随时可领`
        : "激活算力节点后将按秒实时产出收益 · 0% 提现费";
  }
  $("cmpInstantRef").textContent = fmtUSD(c.instantReferralUSDT, 2);
  $("cmpStaticDynamic").textContent = `${fmtUSD(c.totalStaticUSDT, 2)} / ${fmtUSD(c.totalDynamicUSDT, 2)}`;

  // 首屏推荐关系绑定门控：未绑定推荐人（或 ?bind=1 预览）时直接显示绑定页
  const needBind = !u.referrer || AppState.forceBindGate;
  if (needBind) {
    $("bindGateView").classList.add("show");
    $("mainAppView").style.display = "none";
    $("bottomNav").style.display = "none";
  } else {
    $("bindGateView").classList.remove("show");
    $("mainAppView").style.display = "block";
    $("bottomNav").style.display = "grid";
  }

  if (u.referrer) {
    const rootAddr = (ov.contracts?.rootAccount || "0x0000000000000000000000000000000000000001").toLowerCase();
    const refLabel = u.referrer.toLowerCase() === rootAddr ? "官方创世节点" : u.referrerMasked;
    $("myReferrerDisplay").textContent = `已永久绑定上级：${refLabel}（链上不可改）`;
  } else {
    $("myReferrerDisplay").textContent = "尚未绑定上级（请先完成推荐人绑定）";
  }

  // 独立订单列表
  $("cmpOrderCount").textContent = `${c.orders.length} 单`;
  if (c.orders.length === 0) {
    $("cmpOrderList").innerHTML = `<div style="text-align:center;color:var(--muted);font-size:14px;padding:18px 0">暂无算力订单，满 200 USDT 即可激活 3 倍挖矿</div>`;
  } else {
    $("cmpOrderList").innerHTML = c.orders
      .map(
        (o) => `
      <div class="order-item">
        <div class="order-row" style="margin-bottom:6px">
          <strong class="num">订单 #${o.orderId} · 本金 ${fmtUSD(o.principalUSDT, 0)}</strong>
          <span class="tag ${o.status === "ACTIVE" ? "tag-emerald" : "tag-gold"}">${o.status === "ACTIVE" ? "生效中 · 3x" : "已 3 倍出局"}</span>
        </div>
        <div class="progress-track" style="height:8px;margin:6px 0 8px">
          <div class="progress-fill-gold" style="width:${o.progressPct}%"></div>
        </div>
        <div class="order-row order-meta">
          <span class="num">已产 ${fmtUSD(o.earnedUSDT, 2)} / ${fmtUSD(o.maxOutUSDT, 0)}</span>
          <span class="num">已滚释 ${o.releaseCount} 次 (${o.progressPct}%)</span>
        </div>
      </div>`
      )
      .join("");
  }

  // LP 滚存板块
  const lp = u.lp;
  $("lpPoolTotal").textContent = fmtUSD(ov.stats.lpDividendPoolUSDT, 2);
  $("lpTonightPayout").textContent = fmtUSD(ov.stats.nextLPPayoutUSDT, 2);
  $("lpMyEligible").textContent = `${lp.eligibleLP.toFixed(2)} LP`;
  $("lpMyShare").textContent = `${lp.lpSharePct.toFixed(2)}%`;
  $("lpPendingUSDT").textContent = fmtUSD(lp.pendingLPUSDT, 2);
  $("lpEstTonight").textContent = fmtUSD(lp.estNextLPDividendUSDT, 2);
  $("lpTotalSelf").textContent = fmtUSD(lp.totalLPDividendUSDT, 2);
  $("lpTotalRef").textContent = fmtUSD(lp.totalLPReferralUSDT, 2);
  $("lpLotsInfo").innerHTML = `钱包总自持 LP：<strong class="num">${lp.totalLP.toFixed(2)} LP</strong> · 满 24h 生效：<strong class="num text-emerald">${lp.eligibleLP.toFixed(2)} LP</strong> · 未满 24h 等待中：<strong class="num text-gold">${lp.pending24hLP.toFixed(2)} LP</strong>`;

  // 团队面板
  const net = u.network;
  $("teamLevelName").textContent = net.levelName;
  if ($("teamLevelPill")) {
    $("teamLevelPill").textContent = net.levelName;
    $("teamLevelPill").className = `lv-pill lv-${Math.max(0, Math.min(6, Number(net.level || 0)))}`;
  }
  if ($("teamMyAvatar")) $("teamMyAvatar").src = avatarForItem(u, 0);
  if ($("teamMyNickname")) $("teamMyNickname").textContent = u.nickname || maskAddr(u.address);
  $("teamNextGap").textContent =
    net.nextLevelName === "MAX"
      ? "已达最高至尊 V6 等级"
      : `距 ${net.nextLevelName} 小区还差 ${fmtUSD(net.nextLevelGapUSDT, 0)}`;
  $("teamSmallZone").textContent = fmtUSD(net.smallZoneUSDT, 0);
  $("teamBigZone").textContent = fmtUSD(net.bigZoneUSDT, 0);
  $("teamDirectCount").textContent = `${net.directCount} 人`;
  $("myInviteLink").value = `${window.location.origin}/?ref=${u.address}`;
}

function renderLeaderboard() {
  const lb = AppState.leaderboard;
  if (!lb) return;

  // 渲染顶部 8% 荣耀冲榜奖池看板
  const rp = lb.rankPool;
  if (rp && rp.enabled) {
    $("rankPoolCard").style.display = "block";
    AppState.rankPoolEndAt = rp.endAt;
    $("rpTotalUSDT").textContent = fmtUSD(rp.poolTotalUSDT, 2);
    const pctText = Math.round(rp.distributeRatio * 100);
    $("rpDistributeText").innerHTML = `<span style="white-space:nowrap">本期瓜分 ${pctText}%：<strong>${fmtUSD(rp.distributeUSDT, 2)}</strong></span><span style="opacity:.85;white-space:nowrap">· ${100 - pctText}% 滚存</span>`;
    $("rpPeriodLabel").textContent = rp.period === "WEEKLY" ? "距周日 24:00 开奖" : "距每日 24:00 开奖";
    const top1Share = rp.rewardShares && rp.rewardShares[0] ? rp.rewardShares[0] : 30;
    $("rpWinnerSummary").textContent = `前 ${rp.winnerCount} 名梯度瓜分 · 冠军独享 ${top1Share}%`;
    $("rpQualifyText").textContent =
      rp.minQualifyUSDT > 0 ? `上榜门槛 ≥ ${fmtUSD(rp.minQualifyUSDT, 0)}` : "不设最低门槛";
    if ($("btnLbSprint") && rp.tabLabel) {
      $("btnLbSprint").textContent = rp.tabLabel;
    }
  } else if ($("rankPoolCard")) {
    $("rankPoolCard").style.display = "none";
  }

  const type = AppState.activeLbType;
  const data = lb[type];
  const titles = {
    smallZone: "全网小区有效业绩龙虎榜",
    todaySprint: rp && rp.period === "WEEKLY" ? "本周新增算力争霸龙虎榜" : "今日新增算力冲刺龙虎榜",
    lpGuardians: "LP 排行榜",
  };
  $("lbTitleText").textContent = titles[type];

  const valFormatter = (it) => {
    if (type === "smallZone") return fmtUSD(it.smallZoneUSDT, 0);
    if (type === "todaySprint") return "+" + fmtUSD(it.todayNewUSDT, 0);
    return `${it.eligibleLP.toFixed(1)} LP`;
  };

  // Top 3 深绿鎏金阶梯领奖台（左 2nd — 中 1st — 右 3rd）
  const top3 = data.items.slice(0, 3);
  if (top3.length === 0) {
    $("lbPodium").innerHTML = `
      <div class="lb-empty-stage">
        <div class="lb-empty-icon">🏆</div>
        <div class="lb-empty-title">${type === "todaySprint" ? "本期冲刺榜虚位以待" : "暂无上榜数据"}</div>
        <div class="lb-empty-sub">${
          type === "todaySprint" && rp && rp.enabled
            ? `伞下新增有效算力 ≥ ${fmtUSD(rp.minQualifyUSDT, 0)} 即可冲榜，前 ${rp.winnerCount} 名梯度瓜分 8% 荣耀奖池`
            : "完成算力激活或添加 LP 即可登上全网荣耀榜"
        }</div>
      </div>`;
  } else {
    const ordered = [top3[1], top3[0], top3[2]].filter(Boolean);
    $("lbPodium").innerHTML = ordered
      .map(
        (it, idx) => `
    <div class="podium-col rank-${it.rank}">
      <div class="podium-avatar-wrap">
        ${it.rank === 1 ? `<div class="podium-crown">👑</div>` : ""}
        <img class="podium-avatar" src="${avatarForItem(it, idx)}" alt="avatar" />
        <span class="podium-medal-num">${it.rank}</span>
      </div>
      <div class="podium-pedestal">
        <div class="podium-name">${displayNameForItem(it)}</div>
        ${it.nickname ? `<div class="podium-sub-addr num">${it.maskedAddress}</div>` : ""}
        <div style="margin-top:5px">${levelPillHTML(it.level, it.levelName)}</div>
        <div class="podium-stage-val num">${valFormatter(it)}</div>
        ${
          type === "todaySprint" && it.estRewardUSDT > 0
            ? `<div class="podium-reward-chip num">预计领 +${fmtUSD(it.estRewardUSDT, 0)}</div>`
            : ""
        }
      </div>
    </div>`
      )
      .join("");
  }

  // 第 4 名起
  const rest = data.items.slice(3);
  $("lbRows").innerHTML = rest
    .map((it, idx) => {
      const isMe = it.address === AppState.wallet.toLowerCase();
      return `
    <div class="lb-row ${isMe ? "me" : ""}">
      <div class="lb-left">
        <span class="rank-num-badge">${it.rank}</span>
        <img class="rank-avatar" src="${avatarForItem(it, idx + 3)}" alt="avatar" />
        <div style="min-width:0">
          <div class="lb-primary">${displayNameForItem(it)}${isMe ? `<span class="me-pill">我</span>` : ""}</div>
          <div class="lb-sub">${levelPillHTML(it.level, it.levelName)} <span class="num" style="margin-left:4px">${it.nickname ? it.maskedAddress : ""}</span></div>
        </div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <strong class="num lb-val-gold" style="display:block">${valFormatter(it)}</strong>
        ${
          type === "todaySprint" && it.estRewardUSDT > 0
            ? `<span class="reward-chip num">预计领 +${fmtUSD(it.estRewardUSDT, 0)}</span>`
            : ""
        }
      </div>
    </div>`;
    })
    .join("");

  const me = data.me;
  $("lbMyRank").textContent = me && me.rank ? `第 ${me.rank} 名` : "暂未上榜";
  if (type === "todaySprint" && rp && rp.enabled) {
    if (me && me.inAwardZone && me.estRewardUSDT > 0) {
      $("lbMyGap").textContent = `🎁 已入围前 ${rp.winnerCount} 名 · 预计可领 +${fmtUSD(me.estRewardUSDT, 0)}`;
    } else if (me && me.gapToAward > 0) {
      $("lbMyGap").textContent = `距入围前 ${rp.winnerCount} 名领奖还差: ${fmtUSD(me.gapToAward, 0)}`;
    } else {
      $("lbMyGap").textContent = `当期新增 ≥ ${fmtUSD(rp.minQualifyUSDT, 0)} 即可冲刺瓜分奖池`;
    }
  } else {
    $("lbMyGap").textContent =
      me && me.rank === 1
        ? "🏆 当前稳居全网榜一"
        : `距上一名还差: ${type === "lpGuardians" ? `${(me?.gapToNext || 0).toFixed(1)} LP` : fmtUSD(me?.gapToNext || 0, 0)}`;
  }
}

function openRankRuleModal() {
  const rp = AppState.leaderboard?.rankPool;
  if (!rp) return;
  const pctText = Math.round(rp.distributeRatio * 100);
  $("rankRuleOverview").innerHTML =
    `• 奖池来源：全网每笔算力入金的 <strong>8%</strong> 实时注入团队荣耀奖池（当前总额 <strong>${fmtUSD(rp.poolTotalUSDT, 2)}</strong>）。<br/>` +
    `• 开奖周期：<strong>${rp.periodLabel}</strong>，每期瓜分当前池子的 <strong>${pctText}%</strong>（本期预计发放 <strong>${fmtUSD(rp.distributeUSDT, 2)}</strong>），余 <strong>${100 - pctText}%</strong> 自动滚存下期。<br/>` +
    `• 获奖资格：按「${rp.tabLabel}」当期新增伞下有效算力排名，前 <strong>${rp.winnerCount} 名</strong> 且当期新增 ≥ <strong>${fmtUSD(rp.minQualifyUSDT, 0)}</strong> 即可瓜分（未达标名额自动滚存）。`;

  $("rankRuleTierList").innerHTML = (rp.rewardShares || [])
    .map((pct, i) => {
      const rank = i + 1;
      const amt = (rp.distributeUSDT * pct) / 100;
      const medal = rank === 1 ? "🥇 " : rank === 2 ? "🥈 " : rank === 3 ? "🥉 " : "";
      return `
      <div class="rule-tier-row">
        <span>${medal}第 ${rank} 名 <small style="color:var(--muted);font-weight:700">(${pct}%)</small></span>
        <strong class="num text-gold">≈ ${fmtUSD(amt, 2)} USDT</strong>
      </div>`;
    })
    .join("");
  $("rankRuleModal").classList.add("show");
}

async function refreshAll() {
  try {
    const [ov, user, lb] = await Promise.all([
      api("/api/overview"),
      api(`/api/user?address=${encodeURIComponent(AppState.wallet)}`),
      api(`/api/leaderboard?address=${encodeURIComponent(AppState.wallet)}`),
    ]);
    AppState.overview = ov;
    AppState.user = user;
    AppState.leaderboard = lb;
    AppState.liveSyncAt = Date.now();
    renderOverview();
    renderUser();
    renderLeaderboard();
  } catch (err) {
    showToast("数据刷新失败: " + err.message);
  }
}

async function connectWallet() {
  if (window.ethereum) {
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      if (accounts && accounts[0]) {
        const targetChainId = AppState.overview?.contracts?.chainId || 56;
        try {
          if (window.SuperXWeb3) {
            await window.SuperXWeb3.ensureBSCNetwork(targetChainId);
          }
        } catch {
          // 忽略测试网或拒绝切链
        }
        AppState.wallet = accounts[0];
        AppState.walletLive = true;
        showToast("BSC 钱包已连接: " + maskAddr(accounts[0]));
        await refreshAll();
        return;
      }
    } catch {
      showToast("连接取消，继续使用演示账号");
    }
  } else {
    showToast("未检测到钱包插件，当前为实时交互演示账号");
  }
}

if (window.ethereum && typeof window.ethereum.on === "function") {
  window.ethereum.on("accountsChanged", async (accounts) => {
    if (accounts && accounts[0]) {
      AppState.wallet = accounts[0];
      AppState.walletLive = true;
      showToast("已切换钱包: " + maskAddr(accounts[0]));
      await refreshAll();
    }
  });
}

function getLiveContracts() {
  return AppState.overview?.contracts || {};
}

function canUseOnChain(requiredKey) {
  const c = getLiveContracts();
  return Boolean(
    AppState.walletLive &&
      window.SuperXWeb3 &&
      window.SuperXWeb3.hasWallet() &&
      window.SuperXWeb3.isValidAddr(c[requiredKey])
  );
}

async function withBusy(btn, busyText, fn) {
  if (!btn) return fn();
  if (btn.disabled) return;
  const orig = btn.textContent;
  btn.disabled = true;
  if (busyText) btn.textContent = busyText;
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
  }
}

async function drawPoster() {
  const canvas = $("posterCanvas");
  const u = AppState.user || {};
  const net = u.network || {};
  if (window.SuperXPoster) {
    await window.SuperXPoster.renderInvitePoster(canvas, {
      nickname: u.nickname || "",
      maskedAddress: maskAddr(AppState.wallet),
      avatarSrc: avatarForItem(u, 0),
      level: net.level || 0,
      levelName: net.levelName || "V0",
      inviteLink: $("myInviteLink")?.value || `${window.location.origin}/?ref=${AppState.wallet}`,
    });
  }
}

function fmtCountdown(targetMs) {
  const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  const days = Math.floor(diff / 86400);
  const h = String(Math.floor((diff % 86400) / 3600)).padStart(2, "0");
  const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
  const s = String(diff % 60).padStart(2, "0");
  return days > 0 ? `${days}天 ${h}:${m}:${s}` : `${h}:${m}:${s}`;
}

function startCountdown() {
  setInterval(() => {
    // 1. LP 每日 00:00 结算倒计时
    if (AppState.nextLPSettleAt && $("lpCountdown")) {
      $("lpCountdown").textContent = fmtCountdown(AppState.nextLPSettleAt);
    }
    // 2. 8% 荣耀冲榜奖池开奖倒计时
    if (AppState.rankPoolEndAt && $("rpCountdown")) {
      $("rpCountdown").textContent = fmtCountdown(AppState.rankPoolEndAt);
    }
    // 3. 算力 3x 按秒实时产矿跳动（与后端按秒线性释放完全同率）
    const u = AppState.user;
    const ov = AppState.overview;
    if (u && ov && u.compute && AppState.liveSyncAt > 0) {
      const c = u.compute;
      const elapsedSec = Math.max(0, (Date.now() - AppState.liveSyncAt) / 1000);
      const netRate = Number(c.realtimeNetPerSecUSDT || 0);
      const grossRate = Number(c.realtimeGrossPerSecUSDT || 0);
      if (netRate > 0 && c.activeRemainingUSDT > 0) {
        const addGross = Math.min(c.activeRemainingUSDT, grossRate * elapsedSec);
        const addNet = Math.min(c.activeRemainingUSDT * (1 - (ov.rules?.dynamicCapRatio ?? 0.3)), netRate * elapsedSec);
        const curPending = c.pendingComputeUSDT + addNet;
        const curEarned = c.activeEarnedUSDT + addGross;
        const curRem = Math.max(0, c.activeRemainingUSDT - addGross);
        const price = ov.market?.tokenPriceUSDT || 0.0684;
        const curTokens = price > 0 ? curPending / price : 0;

        $("cmpPendingUSDT").textContent = fmtUSD(curPending, 4);
        $("cmpPendingTokens").textContent = curTokens.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        $("cmpEarned").textContent = fmtUSD(curEarned, 2);
        $("cmpRemaining").textContent = fmtUSD(curRem, 2);

        if (c.activePrincipalUSDT > 0) {
          const outMult = ov.rules?.outMultiplier || 3;
          const mult = Math.min(outMult, curEarned / c.activePrincipalUSDT);
          const ratio = Math.min(1, mult / outMult);
          $("gaugeArcPath").setAttribute("stroke-dashoffset", (276.46 * (1 - ratio)).toFixed(2));
          $("cmpGaugeMult").innerHTML = `${mult.toFixed(2)}x <small>/ ${outMult.toFixed(2)}x</small>`;
        }
      }
    }
  }, 1000);
}

// 事件绑定
function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });
  document.querySelectorAll("[data-go-tab]").forEach((el) => {
    el.addEventListener("click", () => switchTab(el.dataset.goTab));
  });

  $("btnLang").addEventListener("click", () => {
    const idx = LANG_ORDER.indexOf(AppState.lang);
    AppState.lang = LANG_ORDER[(idx + 1) % LANG_ORDER.length];
    applyLang();
  });

  $("btnWallet").addEventListener("click", connectWallet);

  // 金额快捷档位
  document.querySelectorAll("#depositPresets .preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#depositPresets .preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("inputDepositUSDT").value = btn.dataset.amt;
    });
  });

  // 首屏绑定推荐人确认（必须填写有效推荐人地址；已部署合约时同步上链）
  $("btnBindGateConfirm").addEventListener("click", () =>
    withBusy($("btnBindGateConfirm"), "绑定处理中…", async () => {
      const ref = $("bindGateInput").value.trim();
      if (!ref || !/^0x[0-9a-fA-F]{40}$/.test(ref)) {
        if (AppState.forceBindGate && AppState.user?.referrer) {
          AppState.forceBindGate = false;
          renderUser();
          return;
        }
        return showToast("必须填写有效的 0x 推荐人钱包地址才能绑定并入金");
      }
      if (ref.toLowerCase() === AppState.wallet.toLowerCase()) {
        return showToast("不能绑定自己的钱包地址为推荐人");
      }
      try {
        if (canUseOnChain("protocolAddress")) {
          await window.SuperXWeb3.bindReferrerOnChain(getLiveContracts(), ref, showToast);
        }
        await api("/api/bind", {
          method: "POST",
          body: JSON.stringify({ user: AppState.wallet, referrer: ref }),
        });
        AppState.forceBindGate = false;
        showToast("推荐关系绑定成功！欢迎进入 喜羊羊 · SuperX");
        await refreshAll();
      } catch (e) {
        if (AppState.forceBindGate && AppState.user?.referrer) {
          AppState.forceBindGate = false;
          renderUser();
          return;
        }
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // 算力入金（真实链上模式：先向后端申请 4% 直推路由签名 -> USDT approve + purchaseCompute 上链 -> 同步账本）
  $("btnDeposit").addEventListener("click", () =>
    withBusy($("btnDeposit"), "提交链上入金…", async () => {
      const amt = Number($("inputDepositUSDT").value || 0);
      const ref = AppState.user?.referrer || $("bindGateInput")?.value.trim() || null;
      try {
        let txHash = null;
        if (canUseOnChain("protocolAddress")) {
          showToast("正在核算链上直推分账路由…");
          const splitPlan = await api("/api/compute/preview-split", {
            method: "POST",
            body: JSON.stringify({ user: AppState.wallet, amountUSDT: amt, referrer: ref }),
          });
          const onchain = await window.SuperXWeb3.purchaseComputeOnChain(
            getLiveContracts(),
            { amountUSDT: amt, referrer: ref, splitPlan },
            showToast
          );
          txHash = onchain.txHash;
        }
        const res = await api("/api/compute/deposit", {
          method: "POST",
          body: JSON.stringify({ user: AppState.wallet, amountUSDT: amt, referrer: ref, txHash }),
        });
        showToast(
          txHash
            ? `链上入场成功！订单 #${res.order.orderId} 已激活 (${txHash.slice(0, 10)}...)`
            : `入场成功！订单 #${res.order.orderId} 已激活 3 倍出局，60% 已买币销毁！`
        );
        await refreshAll();
      } catch (e) {
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // 领取算力金本位等值喜羊羊（真实链上模式：后端签发 EIP-712 凭证 -> 调 SuperXRewardVault.claim）
  $("btnClaimCompute").addEventListener("click", () =>
    withBusy($("btnClaimCompute"), "领取中…", async () => {
      try {
        const res = await api("/api/claim", {
          method: "POST",
          body: JSON.stringify({ user: AppState.wallet, category: "COMPUTE_TOKEN" }),
        });
        if (canUseOnChain("vaultAddress") && res.voucher && res.voucher.mode === "EIP712_LIVE") {
          const onchain = await window.SuperXWeb3.claimRewardOnChain(getLiveContracts(), res.voucher, showToast);
          showToast(`链上 0 费领币成功 (${onchain.txHash.slice(0, 10)}...)：+${res.record.payoutAmount} 喜羊羊`);
        } else {
          showToast(`0 费领取成功：+${res.record.payoutAmount} 喜羊羊（≈ ${fmtUSD(res.record.usdAmount)}）`);
        }
        await refreshAll();
      } catch (e) {
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // 领取 LP 分红 USDT
  $("btnClaimLP").addEventListener("click", () =>
    withBusy($("btnClaimLP"), "领取中…", async () => {
      try {
        const res = await api("/api/claim", {
          method: "POST",
          body: JSON.stringify({ user: AppState.wallet, category: "LP_DIVIDEND_USDT" }),
        });
        if (canUseOnChain("vaultAddress") && res.voucher && res.voucher.mode === "EIP712_LIVE") {
          const onchain = await window.SuperXWeb3.claimRewardOnChain(getLiveContracts(), res.voucher, showToast);
          showToast(`链上 0 费领分红成功 (${onchain.txHash.slice(0, 10)}...)：+${res.record.payoutAmount} USDT`);
        } else {
          showToast(`0 费领取成功：+${res.record.payoutAmount} USDT 已到账！`);
        }
        await refreshAll();
      } catch (e) {
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // LP USDT 快捷档位与输入监听
  document.querySelectorAll("#lpUsdtPresets .preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#lpUsdtPresets .preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("inputLPUSDT").value = btn.dataset.amt;
      updateLPZapPreview();
    });
  });
  $("inputLPUSDT").addEventListener("input", updateLPZapPreview);

  // 站内 USDT 一键买币组 LP（真实链上模式：USDT approve -> SuperXLPRouter.addLiquidityWithUSDT）
  $("btnAddLP").addEventListener("click", () =>
    withBusy($("btnAddLP"), "一键组 LP 中…", async () => {
      const usd = Number($("inputLPUSDT").value || 0);
      const minLP = Number(AppState.overview?.rules?.minLPDepositUSDT ?? 200);
      if (usd < minLP) return showToast(`USDT 一键组 LP 最低 ${minLP} USDT 起步`);
      const ref = AppState.user?.referrer || $("bindGateInput")?.value.trim() || null;
      try {
        let txHash = null;
        if (canUseOnChain("lpRouterAddress")) {
          const onchain = await window.SuperXWeb3.zapUSDTToLPOnChain(
            getLiveContracts(),
            { amountUSDT: usd, referrer: ref },
            showToast
          );
          txHash = onchain.txHash;
        }
        const res = await api("/api/lp/add", {
          method: "POST",
          body: JSON.stringify({
            user: AppState.wallet,
            amountUSDT: usd,
            referrer: ref,
            txHash,
          }),
        });
        const z = res.zap;
        if (txHash) {
          showToast(`链上 USDT 一键组 LP 成功 (${txHash.slice(0, 10)}...)，官方 LP 已直达钱包！`);
        } else if (z) {
          showToast(
            `USDT 一键组 LP 成功！自动买进 ${Math.round(z.tokenBought).toLocaleString()} 喜羊羊 + ${z.bnbSwapped.toFixed(3)} BNB，+${z.lpMinted} LP 已直达钱包！`
          );
        } else {
          showToast(`一键加池成功！官方薄饼 LP 已直接进入您的钱包，满 24h 自动分红！`);
        }
        await refreshAll();
      } catch (e) {
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // 站内赎回 LP（真实链上模式：LP approve -> SuperXLPRouter.removeLiquidity）
  $("btnRemoveLP").addEventListener("click", () =>
    withBusy($("btnRemoveLP"), "赎回中…", async () => {
      try {
        let rem = 0;
        let txHash = null;
        if (canUseOnChain("lpRouterAddress") && window.SuperXWeb3.isValidAddr(getLiveContracts().lpPairAddress)) {
          const onchain = await window.SuperXWeb3.removeLPOnChain(getLiveContracts(), { ratio: 0.5 }, showToast);
          txHash = onchain.txHash;
          rem = Math.max(0.01, Math.round(onchain.removedLP * 100) / 100);
        } else {
          const cur = AppState.user?.lp?.totalLP || 0;
          if (cur <= 0) return showToast("当前钱包暂无可赎回 LP");
          rem = Math.max(0.01, Math.round(cur * 0.5 * 100) / 100);
        }
        await api("/api/lp/remove", {
          method: "POST",
          body: JSON.stringify({ user: AppState.wallet, amountLP: rem, txHash }),
        });
        showToast(
          txHash
            ? `链上赎回成功 (${txHash.slice(0, 10)}...)！喜羊羊 + BNB 已退回您的钱包`
            : `已成功赎回 ${rem} LP 为 喜羊羊 + BNB！`
        );
        await refreshAll();
      } catch (e) {
        showToast(window.SuperXWeb3 ? window.SuperXWeb3.parseWeb3Error(e) : e.message);
      }
    })
  );

  // 龙虎榜 / 团队切换
  document.querySelectorAll("#netMainSegment button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#netMainSegment button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $("sub-honor").style.display = btn.dataset.sub === "honor" ? "block" : "none";
      $("sub-team").style.display = btn.dataset.sub === "team" ? "block" : "none";
    });
  });

  // 8% 荣耀冲榜奖池规则说明弹窗
  $("btnRankRule")?.addEventListener("click", openRankRuleModal);
  $("btnCloseRankRule")?.addEventListener("click", () => $("rankRuleModal").classList.remove("show"));
  $("btnGoSprintNow")?.addEventListener("click", () => {
    $("rankRuleModal").classList.remove("show");
    document.querySelectorAll("#lbTypeSegment button").forEach((b) => {
      b.classList.toggle("active", b.dataset.lb === "todaySprint");
    });
    AppState.activeLbType = "todaySprint";
    renderLeaderboard();
  });

  // 龙虎榜三维度切换
  document.querySelectorAll("#lbTypeSegment button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#lbTypeSegment button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      AppState.activeLbType = btn.dataset.lb;
      renderLeaderboard();
    });
  });

  // 复制邀请链接
  $("btnCopyInvite").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("myInviteLink").value);
      showToast("专属邀请链接已复制！");
    } catch {
      $("myInviteLink").select();
      document.execCommand("copy");
      showToast("专属邀请链接已复制！");
    }
  });

  // 编辑榜单名片弹窗（自定义头像 + 改名字）
  const openProfileModal = () => {
    const u = AppState.user || {};
    AppState.draftAvatar = u.avatar || avatarForItem(u, 0);
    $("profileAvatarPreview").src = AppState.draftAvatar;
    $("inputNickname").value = u.nickname || "";
    document.querySelectorAll("#presetAvatars .preset-avatar-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.src === AppState.draftAvatar);
    });
    $("profileModal").classList.add("show");
  };
  $("btnOpenProfileHonor")?.addEventListener("click", openProfileModal);
  $("btnOpenProfileTeam")?.addEventListener("click", openProfileModal);
  $("btnCloseProfile").addEventListener("click", () => $("profileModal").classList.remove("show"));
  $("btnPickAvatar").addEventListener("click", () => $("inputAvatarFile").click());

  document.querySelectorAll("#presetAvatars .preset-avatar-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      AppState.draftAvatar = btn.dataset.src;
      $("profileAvatarPreview").src = AppState.draftAvatar;
      document.querySelectorAll("#presetAvatars .preset-avatar-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  // 本地选择图片后自动居中裁切压缩为 160x160 轻量头像
  $("inputAvatarFile").addEventListener("change", (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const cv = document.createElement("canvas");
        cv.width = size;
        cv.height = size;
        const ctx = cv.getContext("2d");
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        AppState.draftAvatar = cv.toDataURL("image/jpeg", 0.82);
        $("profileAvatarPreview").src = AppState.draftAvatar;
        document.querySelectorAll("#presetAvatars .preset-avatar-btn").forEach((b) => b.classList.remove("active"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  $("btnSaveProfile").addEventListener("click", async () => {
    const nickname = $("inputNickname").value.trim();
    try {
      await api("/api/user/profile", {
        method: "POST",
        body: JSON.stringify({
          user: AppState.wallet,
          nickname,
          avatar: AppState.draftAvatar,
        }),
      });
      $("profileModal").classList.remove("show");
      showToast("榜单名片已保存，排行榜实时生效！");
      await refreshAll();
    } catch (e) {
      showToast(e.message);
    }
  });

  // 分享海报（异步渲染 1080×1920 高清专属海报）
  $("btnPoster").addEventListener("click", async () => {
    $("posterModal").classList.add("show");
    await drawPoster();
  });
  $("btnClosePoster").addEventListener("click", () => $("posterModal").classList.remove("show"));
  $("btnDownloadPoster").addEventListener("click", () => {
    const a = document.createElement("a");
    a.download = "SuperX-AI-XiYangYang-Invite.png";
    a.href = $("posterCanvas").toDataURL("image/png");
    a.click();
    showToast("高清邀请海报已保存！");
  });
}

// 启动初始化（自动读取 URL 邀请参数 ?ref=0x...）
const urlRef = new URLSearchParams(window.location.search).get("ref");
if (urlRef && $("bindGateInput")) $("bindGateInput").value = urlRef;

bindEvents();
applyLang();
startCountdown();
refreshAll();
