/**
 * SuperX AI · 喜羊羊 BSC 链上钱包交互模块（基于本地 ethers v6，零外部 CDN 依赖）
 * - 当钱包已连接且后台已配置真实合约地址时，自动执行真实 BSC 主网/测试网链上交易
 * - 自动完成切链、USDT/LP 授权检查与 approve、交易上链确认与人类可读报错提示
 */
(function () {
  const ERC20_ABI = [
    "function balanceOf(address owner) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 value) returns (bool)",
    "function decimals() view returns (uint8)",
  ];

  const PROTOCOL_ABI = [
    "function bindReferrer(address referrer)",
    "function isRegistered(address user) view returns (bool)",
    "function depositNonces(address user) view returns (uint256)",
    "function purchaseCompute(uint256 amountUSDT, address referrer, uint256 minBurnOut, address[] refRecipients, uint256[] refAmounts, uint256 deadline, bytes routeSignature) returns (uint256)",
  ];

  const LP_ROUTER_ABI = [
    "function addLiquidityWithUSDT(uint256 usdtAmount, uint256 minTotalBnbOut, uint256 minTokenBought, uint256 tokenMinLP, uint256 bnbMinLP, address referrer, uint256 deadline) returns (uint256 tokenUsed, uint256 bnbUsed, uint256 lpMinted)",
    "function removeLiquidity(uint256 lpAmount, uint256 tokenMin, uint256 bnbMin, uint256 deadline) returns (uint256 tokenReceived, uint256 bnbReceived)",
  ];

  const VAULT_ABI = [
    "function claim(uint256 claimId, uint8 category, uint256 usdAmount, uint256 fixedTokenAmount, uint256 minTokenOut, uint256 deadline, bytes signature)",
  ];

  const CHAIN_PARAMS = {
    56: {
      chainId: "0x38",
      chainName: "BNB Smart Chain",
      nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
      rpcUrls: ["https://bsc-dataseed.binance.org/"],
      blockExplorerUrls: ["https://bscscan.com/"],
    },
    97: {
      chainId: "0x61",
      chainName: "BNB Smart Chain Testnet",
      nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
      rpcUrls: ["https://data-seed-prebsc-1-s1.binance.org:8545/"],
      blockExplorerUrls: ["https://testnet.bscscan.com/"],
    },
  };

  function isValidAddr(addr) {
    return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr.trim());
  }

  function hasWallet() {
    return Boolean(window.ethereum && window.ethers);
  }

  function parseWeb3Error(err) {
    if (!err) return "链上交易失败";
    if (err.code === 4001 || err.code === "ACTION_REJECTED") return "您已取消钱包签名或交易";
    const msg = err.shortMessage || err.reason || err.message || String(err);
    if (msg.includes("insufficient funds")) return "钱包 BNB 余额不足以支付矿工费 (Gas)";
    if (msg.includes("DepositBelowMinimum")) return "入金金额低于合约最低起投门槛";
    if (msg.includes("InvalidReferrer") || msg.includes("ZeroAddress")) return "推荐人地址无效或尚未在链上注册";
    if (msg.includes("AlreadyBound")) return "该钱包已永久绑定推荐人";
    if (msg.includes("AlreadyClaimed")) return "该笔奖励凭证已领取过，不可重复领取";
    if (msg.includes("InsufficientPoolBalance")) return "矿池储备或授权额度不足，请联系运营方补充";
    if (msg.includes("DailyLimitExceeded")) return "已触发单日提现安全熔断上限，请明日再试";
    return msg.length > 90 ? msg.slice(0, 90) + "..." : msg;
  }

  async function ensureBSCNetwork(targetChainId = 56) {
    if (!window.ethereum) throw new Error("未检测到 Web3 钱包插件");
    const cid = Number(targetChainId || 56);
    const hexId = "0x" + cid.toString(16);
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: hexId }],
      });
    } catch (err) {
      if (err && err.code === 4902 && CHAIN_PARAMS[cid]) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [CHAIN_PARAMS[cid]],
        });
      } else {
        throw err;
      }
    }
  }

  async function getSigner(targetChainId = 56) {
    if (!hasWallet()) throw new Error("未检测到 Web3 钱包或 ethers 库");
    await ensureBSCNetwork(targetChainId);
    const provider = new window.ethers.BrowserProvider(window.ethereum);
    return provider.getSigner();
  }

  async function ensureTokenAllowance(tokenAddr, spenderAddr, amountWei, signer, onStatus) {
    const token = new window.ethers.Contract(tokenAddr, ERC20_ABI, signer);
    const owner = await signer.getAddress();
    const bal = await token.balanceOf(owner);
    if (bal < amountWei) {
      throw new Error("钱包余额不足，请先充值后再试");
    }
    const allow = await token.allowance(owner, spenderAddr);
    if (allow < amountWei) {
      onStatus?.("首次操作需授权代币，请在钱包中点击确认授权…");
      const tx = await token.approve(spenderAddr, amountWei);
      onStatus?.("等待链上授权确认…");
      await tx.wait();
    }
  }

  async function bindReferrerOnChain(contracts, referrer, onStatus) {
    const signer = await getSigner(contracts.chainId);
    const protocol = new window.ethers.Contract(contracts.protocolAddress, PROTOCOL_ABI, signer);
    const user = await signer.getAddress();
    const already = await protocol.isRegistered(user);
    if (already) return { alreadyBound: true, txHash: null };
    onStatus?.("请在钱包中确认绑定推荐人交易…");
    const tx = await protocol.bindReferrer(referrer);
    onStatus?.("等待链上确认绑定关系…");
    const receipt = await tx.wait();
    return { alreadyBound: false, txHash: receipt.hash };
  }

  async function purchaseComputeOnChain(contracts, { amountUSDT, referrer, splitPlan }, onStatus) {
    const signer = await getSigner(contracts.chainId);
    const amountWei = window.ethers.parseUnits(String(amountUSDT), 18);

    await ensureTokenAllowance(contracts.usdtAddress, contracts.protocolAddress, amountWei, signer, onStatus);

    const protocol = new window.ethers.Contract(contracts.protocolAddress, PROTOCOL_ABI, signer);
    const recipients = (splitPlan?.payouts || []).map((p) => p.recipient);
    const amountsWei = (splitPlan?.payouts || []).map((p) => window.ethers.parseUnits(String(p.amountUSDT), 18));
    const deadline = Number(splitPlan?.deadline || Math.floor(Date.now() / 1000) + 600);
    const signature = splitPlan?.mode === "EIP712_LIVE" && splitPlan?.signature ? splitPlan.signature : "0x";
    const effectiveRef = isValidAddr(referrer) ? referrer : window.ethers.ZeroAddress;

    onStatus?.("请在钱包中确认算力节点入金交易…");
    const tx = await protocol.purchaseCompute(
      amountWei,
      effectiveRef,
      0n,
      recipients,
      amountsWei,
      deadline,
      signature
    );
    onStatus?.("交易已广播，等待 BSC 区块确认…");
    const receipt = await tx.wait();
    return { txHash: receipt.hash };
  }

  async function zapUSDTToLPOnChain(contracts, { amountUSDT, referrer }, onStatus) {
    const signer = await getSigner(contracts.chainId);
    const amountWei = window.ethers.parseUnits(String(amountUSDT), 18);

    await ensureTokenAllowance(contracts.usdtAddress, contracts.lpRouterAddress, amountWei, signer, onStatus);

    const router = new window.ethers.Contract(contracts.lpRouterAddress, LP_ROUTER_ABI, signer);
    const effectiveRef = isValidAddr(referrer) ? referrer : window.ethers.ZeroAddress;
    const deadline = Math.floor(Date.now() / 1000) + 600;

    onStatus?.("请在钱包中确认 USDT 一键买币组 LP 交易…");
    const tx = await router.addLiquidityWithUSDT(amountWei, 0n, 0n, 0n, 0n, effectiveRef, deadline);
    onStatus?.("正在链上自动买币并组建官方 LP，等待确认…");
    const receipt = await tx.wait();
    return { txHash: receipt.hash };
  }

  async function removeLPOnChain(contracts, { ratio = 0.5 }, onStatus) {
    const signer = await getSigner(contracts.chainId);
    const owner = await signer.getAddress();
    const lpToken = new window.ethers.Contract(contracts.lpPairAddress, ERC20_ABI, signer);
    const lpBal = await lpToken.balanceOf(owner);
    if (lpBal <= 0n) throw new Error("您当前钱包中没有可赎回的官方薄饼 LP");

    const pctBps = BigInt(Math.max(1, Math.min(10000, Math.round(ratio * 10000))));
    const removeWei = (lpBal * pctBps) / 10000n;
    if (removeWei <= 0n) throw new Error("可赎回 LP 数量过小");

    await ensureTokenAllowance(contracts.lpPairAddress, contracts.lpRouterAddress, removeWei, signer, onStatus);

    const router = new window.ethers.Contract(contracts.lpRouterAddress, LP_ROUTER_ABI, signer);
    const deadline = Math.floor(Date.now() / 1000) + 600;
    onStatus?.("请在钱包中确认赎回 LP 交易…");
    const tx = await router.removeLiquidity(removeWei, 0n, 0n, deadline);
    onStatus?.("正在链上拆回 喜羊羊 + BNB 至您的钱包…");
    const receipt = await tx.wait();
    return {
      txHash: receipt.hash,
      removedLP: Number(window.ethers.formatUnits(removeWei, 18)),
    };
  }

  async function claimRewardOnChain(contracts, voucher, onStatus) {
    const signer = await getSigner(contracts.chainId);
    const vault = new window.ethers.Contract(contracts.vaultAddress, VAULT_ABI, signer);
    onStatus?.("请在钱包中确认 0 费领奖交易…");
    const tx = await vault.claim(
      BigInt(voucher.claimId),
      Number(voucher.category),
      BigInt(voucher.usdAmountWei),
      BigInt(voucher.fixedTokenAmountWei),
      0n,
      BigInt(voucher.deadline),
      voucher.signature
    );
    onStatus?.("等待链上金库合约发奖确认…");
    const receipt = await tx.wait();
    return { txHash: receipt.hash };
  }

  window.SuperXWeb3 = {
    isValidAddr,
    hasWallet,
    parseWeb3Error,
    ensureBSCNetwork,
    bindReferrerOnChain,
    purchaseComputeOnChain,
    zapUSDTToLPOnChain,
    removeLPOnChain,
    claimRewardOnChain,
  };
})();
