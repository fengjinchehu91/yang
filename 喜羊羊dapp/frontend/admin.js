const $ = (id) => document.getElementById(id);
const SESSION_KEY = "superx_admin_session";
const ADDR_KEY = "superx_admin_address";
let adminSession = sessionStorage.getItem(SESSION_KEY) || "";
let adminAddress = sessionStorage.getItem(ADDR_KEY) || "";
let dashboardData = null;

function maskAddr(a) {
  if (!a || a.length < 10) return a || "-";
  return a.slice(0, 6) + "..." + a.slice(-4);
}

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 3000);
}

async function adminApi(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: {
      "Content-Type": "application/json",
      ...(adminSession ? { "X-Admin-Session": adminSession } : {}),
      ...(opts.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && adminSession) {
      clearSession();
    }
    throw new Error(data.error || "请求失败");
  }
  return data;
}

function clearSession() {
  adminSession = "";
  adminAddress = "";
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(ADDR_KEY);
  $("adminMain").style.display = "none";
  $("authBox").style.display = "block";
}

function fmtUSD(n) {
  return "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function renderDashboard() {
  const d = dashboardData;
  const s = d.stats;
  const c = d.config;

  const kpis = [
    ["全网累计入金 (USDT)", fmtUSD(s.totalDepositedUSDT), "#0a3f2c"],
    ["有效在投总本金", fmtUSD(s.totalActivePrincipalUSDT), "#116445"],
    ["全网 3x 剩余负债水位", fmtUSD(s.totalRemainingLiabilityUSDT), "#b8442f"],
    ["60% 累计黑洞销毁", `${Number(s.totalProtocolBurnedTokens).toLocaleString()} <small style="font-size:14px;white-space:nowrap">喜羊羊</small>`, "#92620f"],
    ["20% 国库池余额", fmtUSD(s.treasuryUSDT), "#1d2a23"],
    ["8% 团队沉淀池余额", fmtUSD(s.teamPoolUSDT), "#1d2a23"],
    ["8% LP 滚存池当前水位", fmtUSD(s.lpDividendPoolUSDT), "#0d5138"],
    ["矿池 喜羊羊 储备余额", `${Number(s.tokenReserveBalance).toLocaleString()} <small style="font-size:14px;white-space:nowrap">喜羊羊</small>`, "#92620f"],
  ];

  $("kpiGrid").innerHTML = kpis
    .map(
      ([label, val, color]) => `
    <div class="card kpi">
      <span>${label}</span>
      <strong style="color:${color}">${val}</strong>
    </div>`
    )
    .join("");

  // 算力参数
  $("fMinDeposit").value = c.compute.minDepositUSDT;
  $("fPromoUnlock").value = c.compute.promoUnlockUSDT;
  $("fMinClaim").value = c.compute.minClaimUSDT;
  $("fOutMult").value = c.compute.outMultiplier;
  $("fDailyRate").value = c.compute.dailyStaticRate;
  $("fDynCap").value = c.compute.dynamicCapRatio;
  $("fCmpGlobalLimit").value = c.compute.dailyGlobalDepositLimitUSDT || 0;
  $("fCmpUserLimit").value = c.compute.dailyUserDepositLimitUSDT || 0;
  $("fReleaseHours").value = c.compute.releaseIntervalHours;
  $("bpsBurn").value = c.compute.splitBps.buybackBurn;
  $("bpsTreasury").value = c.compute.splitBps.treasury;
  $("bpsLP").value = c.compute.splitBps.lpPool;
  $("bpsTeam").value = c.compute.splitBps.teamPool;
  $("bpsRef").value = c.compute.splitBps.referral;

  // LP & 龙虎榜参数
  if ($("fLPMinDeposit")) $("fLPMinDeposit").value = c.lp.minDepositUSDT ?? 200;
  $("fLPHours").value = c.lp.eligibleHours;
  $("fLPRatio").value = c.lp.dailyDistributeRatio;
  $("fLPRef").value = c.lp.directReferralRatio;
  $("fLPSettleHour").value = c.lp.settleHourUTC8;
  $("fLPGlobalLimit").value = c.lp.dailyGlobalDepositLimitUSDT || 0;
  $("fLPUserLimit").value = c.lp.dailyUserDepositLimitUSDT || 0;
  $("fLPExcluded").value = (c.lp.excludedAddresses || []).join("\n");
  $("fLBTop").value = c.leaderboard.topLimit;
  $("fMarketPrice").value = c.market.tokenPriceUSDT;
  $("fLBExcluded").value = (c.leaderboard.excludedAddresses || []).join("\n");

  // 8% 荣耀冲榜奖池参数回填
  const rpCfg = c.leaderboard.pool || {
    period: "DAILY",
    distributeRatio: 0.5,
    minQualifyUSDT: 2000,
    rewardShares: [30, 20, 15, 7.5, 7.5, 4, 4, 4, 4, 4],
  };
  if ($("fRankPeriod")) $("fRankPeriod").value = rpCfg.period || "DAILY";
  if ($("fRankDistRatio")) $("fRankDistRatio").value = rpCfg.distributeRatio ?? 0.5;
  if ($("fRankMinQualify")) $("fRankMinQualify").value = rpCfg.minQualifyUSDT ?? 2000;
  if ($("fRankShares")) $("fRankShares").value = (rpCfg.rewardShares || []).join(",");
  if ($("rankPoolLiveHint") && d.rankPool) {
    $("rankPoolLiveHint").textContent = `当前 8% 奖池总额：${fmtUSD(d.rankPool.poolTotalUSDT)} · 本期预计瓜分：${fmtUSD(d.rankPool.distributeUSDT)}（前 ${d.rankPool.winnerCount} 名）`;
  }

  // 今日限额实时水位
  const lim = d.dailyLimits || {};
  if ($("cmpLimitTodayInfo")) {
    $("cmpLimitTodayInfo").textContent =
      lim.computeGlobalLimitUSDT > 0
        ? `今日(${lim.dateUTC8}) 全网算力已入金：${fmtUSD(lim.computeGlobalUsedUSDT)} / 限额 ${fmtUSD(lim.computeGlobalLimitUSDT)}（剩余 ${fmtUSD(lim.computeGlobalRemainingUSDT)}）`
        : `今日(${lim.dateUTC8 || "-"}) 全网算力已入金：${fmtUSD(lim.computeGlobalUsedUSDT || 0)}（当前不限额）`;
  }
  if ($("lpLimitTodayInfo")) {
    $("lpLimitTodayInfo").textContent =
      lim.lpGlobalLimitUSDT > 0
        ? `今日(${lim.dateUTC8}) 全网 LP 已入金：${fmtUSD(lim.lpGlobalUsedUSDT)} / 限额 ${fmtUSD(lim.lpGlobalLimitUSDT)}（剩余 ${fmtUSD(lim.lpGlobalRemainingUSDT)}）`
        : `今日(${lim.dateUTC8 || "-"}) 全网 LP 已入金：${fmtUSD(lim.lpGlobalUsedUSDT || 0)}（当前不限额）`;
  }

  // V1~V6 表
  $("levelsTbody").innerHTML = c.compute.levels
    .map(
      (lv, idx) => `
    <tr>
      <td><strong style="color:var(--gold-ink);font-size:15px">${lv.name}</strong></td>
      <td><input type="number" data-lv="${idx}" data-k="minSmallZoneUSDT" value="${lv.minSmallZoneUSDT}" /></td>
      <td><input type="number" step="0.01" data-lv="${idx}" data-k="diffRate" value="${lv.diffRate}" /></td>
      <td><input type="number" step="0.01" data-lv="${idx}" data-k="sameLevelPoolRate" value="${lv.sameLevelPoolRate}" /></td>
    </tr>`
    )
    .join("");

  // 合约与协议钱包
  $("cRewardToken").value = c.contracts.rewardTokenAddress || "";
  $("cLPPair").value = c.contracts.lpPairAddress || "";
  $("cProtocol").value = c.contracts.protocolAddress || "";
  $("cVault").value = c.contracts.vaultAddress || "";
  $("cLPRouter").value = c.contracts.lpRouterAddress || "";
  if ($("cMineWallet")) $("cMineWallet").value = c.contracts.rewardMineWallet || "";
  if ($("cTreasuryWallet")) $("cTreasuryWallet").value = c.contracts.treasuryWallet || "";
  if ($("cTeamPoolWallet")) $("cTeamPoolWallet").value = c.contracts.teamPoolWallet || "";
  if ($("cRefFallbackWallet")) $("cRefFallbackWallet").value = c.contracts.referralFallbackWallet || "";
  if ($("cRootAccount")) $("cRootAccount").value = c.contracts.rootAccount || "";

  $("lBscscan").value = c.links.bscscan || "";
  $("lPancake").value = c.links.pancakeswap || "";
  $("lTelegram").value = c.links.telegram || "";
  $("lTwitter").value = c.links.twitter || "";

  // 8% 龙虎榜开奖获奖明细单
  const rankHist = d.rankRewardHistory || [];
  if ($("rankRewardLogs")) {
    $("rankRewardLogs").innerHTML =
      rankHist.length === 0
        ? `<div class="log-row" style="color:var(--sub)">暂无开奖归档记录（到期自动归档，或可点顶部「手动触发 8% 龙虎榜开奖」演练）</div>`
        : rankHist
            .slice(0, 5)
            .map(
              (rec) => `
        <div class="log-row">
          <strong style="color:var(--gold-ink)">[${rec.periodKey}] 核定发放 ${fmtUSD(rec.totalAwardedUSDT)}（${rec.winnerCount} 人获奖，滚存 ${fmtUSD(rec.rolledOverUSDT)}）</strong>
          <div class="log-time">${new Date(rec.settledAt).toLocaleString()}</div>
          ${
            rec.winners && rec.winners.length > 0
              ? `<div style="margin-top:5px;font-size:12.5px;line-height:1.55">${rec.winners
                  .map((w) => `#${w.rank} ${w.nickname || w.maskedAddress} (${w.rewardPct}%) → <strong>${fmtUSD(w.rewardUSDT)}</strong>`)
                  .join("<br/>")}</div>`
              : `<div style="margin-top:4px;font-size:12.5px;color:var(--sub)">本期无达标地址，奖池 100% 滚存下期</div>`
          }
        </div>`
            )
            .join("");
  }

  // 日志
  $("settleLogs").innerHTML = (d.settlementLogs || [])
    .map(
      (lg) => `
    <div class="log-row">
      <strong style="color:var(--g7)">[${lg.type}]</strong> ${lg.note || ""}
      <div class="log-time">${new Date(lg.timestamp).toLocaleString()}</div>
    </div>`
    )
    .join("");
}

async function loadDashboard() {
  dashboardData = await adminApi("/api/admin/dashboard");
  if ($("adminWhoami") && adminAddress) {
    $("adminWhoami").textContent = `当前管理员钱包：${maskAddr(adminAddress)} · 实时风控大盘与全参数热更新`;
  }
  renderDashboard();
}

async function initAuthGate() {
  try {
    const st = await fetch("/api/admin/auth/status").then((r) => r.json());
    const box = $("authStatusBox");
    if (st.configuredAdminCount > 0) {
      box.innerHTML = `✓ 已启用钱包白名单保护（已授权 <strong>${st.configuredAdminCount}</strong> 个管理员地址），点击下方按钮连接钱包签名进入。`;
    } else if (st.localPreviewEnabled) {
      box.style.background = "#fdf3dc";
      box.style.borderColor = "#e7b54a";
      box.style.color = "#8a5a08";
      box.innerHTML = `🔧 当前已临时开启<strong>仅本机 (127.0.0.1) 预览模式</strong>，可直接点击下方金色按钮浏览管理端界面（上线请关闭此开关并配置 <code>ADMIN_WALLETS</code>）。`;
    } else {
      box.style.background = "#fdf3dc";
      box.style.borderColor = "#e7b54a";
      box.style.color = "#8a5a08";
      box.innerHTML = `⚠️ 服务端尚未配置管理员白名单，当前拒绝所有登录。<br/>请在启动后端时传入环境变量：<code>ADMIN_WALLETS=0x你的管理员钱包地址</code>`;
    }
    if (st.localPreviewEnabled && $("btnLocalPreview")) {
      $("btnLocalPreview").style.display = "inline-flex";
    }
  } catch {
    $("authStatusBox").textContent = "无法连接后端鉴权服务，请稍后重试。";
  }

  // 若当前标签页已有未过期会话，自动恢复进入
  if (adminSession) {
    try {
      await loadDashboard();
      $("authBox").style.display = "none";
      $("adminMain").style.display = "block";
    } catch {
      clearSession();
    }
  }
}

$("btnWalletLogin").addEventListener("click", async () => {
  const btn = $("btnWalletLogin");
  if (!window.ethereum) {
    return toast("未检测到 Web3 钱包：请在 TokenPocket / MetaMask / OKX 钱包浏览器中打开本页");
  }
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "正在连接钱包并请求签名…";
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    const address = accounts && accounts[0];
    if (!address) throw new Error("未获取到钱包地址");

    // 1. 向后端申请一次性随机挑战码（同时校验是否在管理员白名单内）
    const chRes = await fetch("/api/admin/auth/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address }),
    });
    const chData = await chRes.json();
    if (!chRes.ok) throw new Error(chData.error || "申请签名挑战失败");

    // 2. 调起钱包 personal_sign 链下签名（不花 Gas）
    const signature = await window.ethereum.request({
      method: "personal_sign",
      params: [chData.message, address],
    });

    // 3. 提交签名换取短期管理员 Session
    const vfRes = await fetch("/api/admin/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, signature }),
    });
    const vfData = await vfRes.json();
    if (!vfRes.ok) throw new Error(vfData.error || "钱包签名验证失败");

    adminSession = vfData.sessionToken;
    adminAddress = vfData.address;
    sessionStorage.setItem(SESSION_KEY, adminSession);
    sessionStorage.setItem(ADDR_KEY, adminAddress);

    await loadDashboard();
    $("authBox").style.display = "none";
    $("adminMain").style.display = "block";
    toast(`管理员钱包验证通过：${maskAddr(adminAddress)}`);
  } catch (e) {
    toast(e.message || "签名登录已取消或失败");
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
});

$("btnLocalPreview")?.addEventListener("click", async () => {
  try {
    const res = await fetch("/api/admin/auth/local-preview", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "本机预览进入失败");
    adminSession = data.sessionToken;
    adminAddress = data.address;
    sessionStorage.setItem(SESSION_KEY, adminSession);
    sessionStorage.setItem(ADDR_KEY, adminAddress);
    await loadDashboard();
    $("authBox").style.display = "none";
    $("adminMain").style.display = "block";
    toast("已进入本机临时预览模式");
  } catch (e) {
    toast(e.message);
  }
});

$("btnLogout").addEventListener("click", async () => {
  try {
    await adminApi("/api/admin/auth/logout", { method: "POST" });
  } catch {
    // 忽略退出异常
  }
  clearSession();
  toast("已安全退出管理控制台");
});

// ==================== 自有矿池钱包一键 ERC20 approve 授权（方式 B） ====================
function padHex32(hexNoPrefix) {
  return hexNoPrefix.replace(/^0x/i, "").toLowerCase().padStart(64, "0");
}

function encodeApproveData(spender, tokenAmountInt) {
  const wei = BigInt(Math.max(0, Math.floor(Number(tokenAmountInt || 0)))) * 10n ** 18n;
  return "0x095ea7b3" + padHex32(spender) + wei.toString(16).padStart(64, "0");
}

function formatWeiToTokens(hexStr) {
  if (!hexStr || hexStr === "0x") return "0";
  const val = BigInt(hexStr);
  const whole = val / 10n ** 18n;
  return whole.toLocaleString("en-US");
}

async function refreshMineAllowance() {
  const statusEl = $("mineAllowanceStatus");
  const tokenAddr = $("cRewardToken").value.trim();
  const vaultAddr = $("cVault").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr) || !/^0x[0-9a-fA-F]{40}$/.test(vaultAddr)) {
    statusEl.textContent = "请先在上方填入有效的「喜羊羊代币合约地址」与「SuperXRewardVault 金库合约地址」。";
    return;
  }
  if (!window.ethereum) {
    statusEl.textContent = "未检测到 Web3 钱包插件，请在 MetaMask / TokenPocket 浏览器中打开本页查询或授权。";
    return;
  }
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    const owner = accounts && accounts[0];
    if (!owner) return;

    const balHex = await window.ethereum.request({
      method: "eth_call",
      params: [{ to: tokenAddr, data: "0x70a08231" + padHex32(owner) }, "latest"],
    });
    const allowHex = await window.ethereum.request({
      method: "eth_call",
      params: [{ to: tokenAddr, data: "0xdd62ed3e" + padHex32(owner) + padHex32(vaultAddr) }, "latest"],
    });

    statusEl.innerHTML =
      `当前连接矿池钱包：<strong class="mono">${maskAddr(owner)}</strong><br/>` +
      `钱包喜羊羊余额：<strong style="color:var(--g8)">${formatWeiToTokens(balHex)} 喜羊羊</strong> · ` +
      `已授权给金库剩余额度：<strong style="color:var(--gold-ink)">${formatWeiToTokens(allowHex)} 喜羊羊</strong>`;
  } catch (e) {
    statusEl.textContent = "读取链上额度失败：" + (e.message || "请确认钱包已切换至 BSC 网络");
  }
}

async function submitMineApprove(amountInt) {
  const tokenAddr = $("cRewardToken").value.trim();
  const vaultAddr = $("cVault").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(tokenAddr) || !/^0x[0-9a-fA-F]{40}$/.test(vaultAddr)) {
    return toast("请先填入并保存有效的喜羊羊代币地址与金库合约地址");
  }
  if (!window.ethereum) {
    return toast("未检测到 Web3 钱包，请在 TokenPocket / MetaMask 中打开本页操作");
  }
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    const owner = accounts && accounts[0];
    if (!owner) throw new Error("未获取到矿池钱包地址");

    const data = encodeApproveData(vaultAddr, amountInt);
    const txHash = await window.ethereum.request({
      method: "eth_sendTransaction",
      params: [{ from: owner, to: tokenAddr, data }],
    });
    toast(
      amountInt > 0
        ? `已发送授权交易（${Number(amountInt).toLocaleString()} 喜羊羊），Hash: ${txHash.slice(0, 10)}...`
        : `已发送清零授权交易，Hash: ${txHash.slice(0, 10)}...`
    );
    setTimeout(refreshMineAllowance, 4000);
  } catch (e) {
    toast("授权操作取消或失败：" + (e.message || "请重试"));
  }
}

document.querySelectorAll("#approvePresets button").forEach((btn) => {
  btn.addEventListener("click", () => {
    $("inputApproveTokens").value = btn.dataset.approve;
  });
});

$("btnRefreshAllowance")?.addEventListener("click", refreshMineAllowance);
$("btnApproveMine")?.addEventListener("click", () => {
  const amt = Number($("inputApproveTokens").value || 0);
  if (amt <= 0) return toast("请输入大于 0 的授权数量（如需清零请点右侧按钮）");
  submitMineApprove(amt);
});
$("btnRevokeMine")?.addEventListener("click", () => submitMineApprove(0));

initAuthGate();

$("btnSaveCompute").addEventListener("click", async () => {
  try {
    await adminApi("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({
        compute: {
          minDepositUSDT: Number($("fMinDeposit").value),
          promoUnlockUSDT: Number($("fPromoUnlock").value),
          minClaimUSDT: Number($("fMinClaim").value),
          outMultiplier: Number($("fOutMult").value),
          dailyStaticRate: Number($("fDailyRate").value),
          dynamicCapRatio: Number($("fDynCap").value),
          dailyGlobalDepositLimitUSDT: Number($("fCmpGlobalLimit").value || 0),
          dailyUserDepositLimitUSDT: Number($("fCmpUserLimit").value || 0),
          releaseIntervalHours: Number($("fReleaseHours").value),
          splitBps: {
            buybackBurn: Number($("bpsBurn").value),
            treasury: Number($("bpsTreasury").value),
            lpPool: Number($("bpsLP").value),
            teamPool: Number($("bpsTeam").value),
            referral: Number($("bpsRef").value),
          },
        },
      }),
    });
    toast("算力参数已热保存生效！");
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnSaveLP").addEventListener("click", async () => {
  try {
    await adminApi("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({
        lp: {
          minDepositUSDT: Number($("fLPMinDeposit")?.value ?? 200),
          eligibleHours: Number($("fLPHours").value),
          dailyDistributeRatio: Number($("fLPRatio").value),
          directReferralRatio: Number($("fLPRef").value),
          settleHourUTC8: Number($("fLPSettleHour").value),
          dailyGlobalDepositLimitUSDT: Number($("fLPGlobalLimit").value || 0),
          dailyUserDepositLimitUSDT: Number($("fLPUserLimit").value || 0),
          excludedAddresses: $("fLPExcluded").value.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
        },
        leaderboard: {
          topLimit: Number($("fLBTop").value),
          excludedAddresses: $("fLBExcluded").value.split(/\n|,/).map((s) => s.trim()).filter(Boolean),
          pool: {
            enabled: true,
            period: $("fRankPeriod")?.value || "DAILY",
            distributeRatio: Number($("fRankDistRatio")?.value || 0.5),
            minQualifyUSDT: Number($("fRankMinQualify")?.value || 0),
            rewardShares: ($("fRankShares")?.value || "30,20,15,7.5,7.5,4,4,4,4,4")
              .split(/[,，\s]+/)
              .map((x) => Number(x.trim()))
              .filter((x) => Number.isFinite(x) && x > 0),
          },
        },
        market: {
          tokenPriceUSDT: Number($("fMarketPrice").value),
        },
      }),
    });
    toast("LP 与龙虎榜参数已更新！");
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnSaveLevels").addEventListener("click", async () => {
  const levels = dashboardData.config.compute.levels.map((lv) => ({ ...lv }));
  document.querySelectorAll("#levelsTbody input").forEach((inp) => {
    const idx = Number(inp.dataset.lv);
    levels[idx][inp.dataset.k] = Number(inp.value);
  });
  try {
    await adminApi("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({ compute: { levels } }),
    });
    toast("V1~V6 等级参数已校验并生效！");
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnSaveContracts").addEventListener("click", async () => {
  try {
    await adminApi("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({
        contracts: {
          rewardTokenAddress: $("cRewardToken").value.trim(),
          lpPairAddress: $("cLPPair").value.trim(),
          protocolAddress: $("cProtocol").value.trim(),
          vaultAddress: $("cVault").value.trim(),
          lpRouterAddress: $("cLPRouter").value.trim(),
          rewardMineWallet: $("cMineWallet") ? $("cMineWallet").value.trim() : undefined,
          treasuryWallet: $("cTreasuryWallet") ? $("cTreasuryWallet").value.trim() : undefined,
          teamPoolWallet: $("cTeamPoolWallet") ? $("cTeamPoolWallet").value.trim() : undefined,
          referralFallbackWallet: $("cRefFallbackWallet") ? $("cRefFallbackWallet").value.trim() : undefined,
          rootAccount: $("cRootAccount") ? $("cRootAccount").value.trim() : undefined,
        },
      }),
    });
    toast("合约与收款钱包地址已保存！");
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnSaveLinks").addEventListener("click", async () => {
  try {
    await adminApi("/api/admin/config", {
      method: "PUT",
      body: JSON.stringify({
        links: {
          bscscan: $("lBscscan").value.trim(),
          pancakeswap: $("lPancake").value.trim(),
          telegram: $("lTelegram").value.trim(),
          twitter: $("lTwitter").value.trim(),
        },
      }),
    });
    toast("生态外链已保存！");
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnRunComputeSettle").addEventListener("click", async () => {
  try {
    const r = await adminApi("/api/admin/settle/compute", {
      method: "POST",
      body: JSON.stringify({ forceOneCycle: true }),
    });
    toast(`算力滚释完成：释放 ${r.result.ordersReleased} 笔订单，静态 ${fmtUSD(r.result.totalStaticReleasedUSDT)} / 动态 ${fmtUSD(r.result.totalDynamicReleasedUSDT)}`);
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnRunLPSettle").addEventListener("click", async () => {
  try {
    const r = await adminApi("/api/admin/settle/lp", { method: "POST" });
    toast(`LP 50% 滚存完成：本次发放 ${fmtUSD(r.result.distributedUSDT)}，滚存明日 ${fmtUSD(r.result.rolledOverUSDT)}`);
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});

$("btnRunRankPoolSettle")?.addEventListener("click", async () => {
  try {
    const r = await adminApi("/api/admin/settle/rank-pool", { method: "POST" });
    toast(
      `8% 龙虎榜开奖归档完成：${r.result.winnerCount} 人获奖共 ${fmtUSD(r.result.totalAwardedUSDT)}，滚存下期 ${fmtUSD(r.result.rolledOverUSDT)}`
    );
    await loadDashboard();
  } catch (e) {
    toast(e.message);
  }
});
