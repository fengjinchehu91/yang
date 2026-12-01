const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SuperX AI · 喜羊羊 业务合约全量安全与闭环测试（兼容蝴蝶 2% 税币）", function () {
  const DEAD = "0x000000000000000000000000000000000000dEaD";
  const U = (n) => ethers.parseEther(String(n));

  let owner, root, treasury, teamPool, fallbackWallet, signer, taxCollector, alice, bob, charlie;
  let usdt, wbnb, token, factory, router, pairAddr, vault, protocol, lpRouter;

  beforeEach(async function () {
    [owner, root, treasury, teamPool, fallbackWallet, signer, taxCollector, alice, bob, charlie] =
      await ethers.getSigners();

    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    usdt = await MockUSDT.deploy();

    const MockWBNB = await ethers.getContractFactory("MockWBNB");
    wbnb = await MockWBNB.deploy();

    const MockFactory = await ethers.getContractFactory("MockPancakeFactory");
    factory = await MockFactory.deploy();

    const MockRouter = await ethers.getContractFactory("MockPancakeRouter");
    router = await MockRouter.deploy(await factory.getAddress(), await wbnb.getAddress());

    const MockButterflyToken = await ethers.getContractFactory("MockButterflyToken");
    token = await MockButterflyToken.deploy(taxCollector.address);

    // 1. 建立 USDT / WBNB 底池（模拟 1 BNB = 600 USDT）
    await wbnb.deposit({ value: U(500) });
    await usdt.approve(await router.getAddress(), U(300_000));
    await wbnb.approve(await router.getAddress(), U(500));
    await router.addLiquidity(
      await usdt.getAddress(),
      await wbnb.getAddress(),
      U(300_000),
      U(500),
      0,
      0,
      owner.address,
      9999999999
    );

    // 2. 建立 喜羊羊 / WBNB 底池（1 BNB = 10,000 喜羊羊 => 1 喜羊羊 = 0.06 USDT），并开启 2% 蝴蝶买卖税
    await token.approve(await router.getAddress(), U(10_000_000));
    await router.addLiquidityETH(
      await token.getAddress(),
      U(10_000_000),
      0,
      0,
      owner.address,
      9999999999,
      { value: U(1_000) }
    );
    pairAddr = await factory.getPair(await token.getAddress(), await wbnb.getAddress());
    await token.setPair(pairAddr);

    // 3. 部署 SuperX 3 个核心业务合约
    const Vault = await ethers.getContractFactory("SuperXRewardVault");
    vault = await Vault.deploy(
      await usdt.getAddress(),
      await token.getAddress(),
      await router.getAddress(),
      signer.address
    );

    const Protocol = await ethers.getContractFactory("SuperXComputeProtocol");
    protocol = await Protocol.deploy(
      await usdt.getAddress(),
      await token.getAddress(),
      await router.getAddress(),
      await vault.getAddress(),
      root.address,
      treasury.address,
      teamPool.address,
      fallbackWallet.address,
      signer.address
    );

    const LPRouter = await ethers.getContractFactory("SuperXLPRouter");
    lpRouter = await LPRouter.deploy(
      await token.getAddress(),
      await router.getAddress(),
      await protocol.getAddress()
    );

    await vault.setComputeProtocol(await protocol.getAddress());
    await protocol.setLPRouter(await lpRouter.getAddress());

    // 4. 向矿池储备充入 5,000 万枚「喜羊羊」
    await token.approve(await vault.getAddress(), U(50_000_000));
    await vault.fundRewardToken(U(50_000_000));

    // 给测试用户发放 USDT 与 喜羊羊
    await usdt.mint(alice.address, U(50_000));
    await usdt.mint(bob.address, U(50_000));
    await usdt.mint(charlie.address, U(50_000));
    await token.transfer(alice.address, U(100_000));
  });

  async function signReferralSplit(buyerAddr, amountUSDT, nonce, recipients, amounts, deadline) {
    const chainId = (await ethers.provider.getNetwork()).chainId;
    const domain = {
      name: "SuperXComputeProtocol",
      version: "1",
      chainId,
      verifyingContract: await protocol.getAddress(),
    };
    const types = {
      ReferralSplit: [
        { name: "buyer", type: "address" },
        { name: "amountUSDT", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "payoutsHash", type: "bytes32" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const payoutsHash = ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(["address[]", "uint256[]"], [recipients, amounts])
    );
    return signer.signTypedData(domain, types, {
      buyer: buyerAddr,
      amountUSDT,
      nonce,
      payoutsHash,
      deadline,
    });
  }

  async function signClaimVoucher(claimId, userAddr, category, usdAmount, fixedTokenAmount, deadline) {
    const chainId = (await ethers.provider.getNetwork()).chainId;
    const domain = {
      name: "SuperXRewardVault",
      version: "1",
      chainId,
      verifyingContract: await vault.getAddress(),
    };
    const types = {
      ClaimVoucher: [
        { name: "claimId", type: "uint256" },
        { name: "user", type: "address" },
        { name: "category", type: "uint8" },
        { name: "usdAmount", type: "uint256" },
        { name: "fixedTokenAmount", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    return signer.signTypedData(domain, types, {
      claimId,
      user: userAddr,
      category,
      usdAmount,
      fixedTokenAmount,
      deadline,
    });
  }

  it("1. 低于 200 U 起投门槛应拒绝，满 200 U 精准执行 60/20/8/8/4 链上分流 + 4% 直推 USDT 秒到账 + 溢出沉淀", async function () {
    await usdt.connect(alice).approve(await protocol.getAddress(), U(20_000));
    await usdt.connect(bob).approve(await protocol.getAddress(), U(20_000));

    // 199 U 拒绝
    await expect(
      protocol.connect(alice).purchaseCompute(U(199), root.address, 0, [], [], 0, "0x")
    ).to.be.revertedWithCustomError(protocol, "DepositBelowMinimum");

    // Alice 投 1000 U（挂在 root 下，假设 root 不拿直推 -> 4% 全部溢出进沉淀钱包）
    const dl = Math.floor(Date.now() / 1000) + 3600;
    const sigAlice = await signReferralSplit(alice.address, U(1000), 0, [], [], dl);
    await protocol.connect(alice).purchaseCompute(U(1000), root.address, 1, [], [], dl, sigAlice);

    expect(await usdt.balanceOf(treasury.address)).to.equal(U(200)); // 20%
    expect(await usdt.balanceOf(teamPool.address)).to.equal(U(80)); // 8%
    expect(await vault.lpDividendPoolUSDT()).to.equal(U(80)); // 8%
    expect(await usdt.balanceOf(fallbackWallet.address)).to.equal(U(40)); // 4% 无合格上级溢出沉淀
    expect(await token.balanceOf(DEAD)).to.be.gt(0n); // 60% 买 2% 税币打入黑洞成功！

    // Bob 挂在 Alice 下投 10,000 U -> 4% = 400 U，假设 Alice 只剩 250 U 3x 额度、剩余 150 U 烧伤溢给沉淀
    const aliceUsdtBefore = await usdt.balanceOf(alice.address);
    const fbBefore = await usdt.balanceOf(fallbackWallet.address);
    const sigBob = await signReferralSplit(
      bob.address,
      U(10_000),
      0,
      [alice.address],
      [U(250)],
      dl
    );
    await protocol.connect(bob).purchaseCompute(
      U(10_000),
      alice.address,
      1,
      [alice.address],
      [U(250)],
      dl,
      sigBob
    );

    // 验证 Alice 钱包同笔链上交易立刻秒到 250 USDT！
    expect((await usdt.balanceOf(alice.address)) - aliceUsdtBefore).to.equal(U(250));
    // 溢出 150 USDT 同笔交易自动进沉淀钱包！
    expect((await usdt.balanceOf(fallbackWallet.address)) - fbBefore).to.equal(U(150));
    // 验证 LP 滚存池累计 80 + 800 = 880 USDT
    expect(await vault.lpDividendPoolUSDT()).to.equal(U(880));
  });

  it("2. 非托管 SuperXLPRouter 一键 喜羊羊+BNB 加 LP 直接发回用户自己钱包，且兼容 2% 税币一键拆 LP", async function () {
    const pair = await ethers.getContractAt("IERC20", pairAddr);
    const dl = Math.floor(Date.now() / 1000) + 3600;

    await token.connect(alice).approve(await lpRouter.getAddress(), U(10_000));
    const lpBefore = await pair.balanceOf(alice.address);

    await lpRouter
      .connect(alice)
      .addLiquidityAndBind(U(10_000), 0, 0, root.address, dl, { value: U(1) });

    // LP 直接回到 Alice 自己钱包（薄饼/驴 Swap 随时可见可撤！）且自动绑定了推荐人
    const lpMinted = (await pair.balanceOf(alice.address)) - lpBefore;
    expect(lpMinted).to.be.gt(0n);
    expect(await pair.balanceOf(await lpRouter.getAddress())).to.equal(0n);
    expect(await protocol.referrerOf(alice.address)).to.equal(root.address);

    // 站内一键拆回 喜羊羊 + BNB（兼容 2% 蝴蝶税币）
    await pair.connect(alice).approve(await lpRouter.getAddress(), lpMinted);
    const tokenBefore = await token.balanceOf(alice.address);
    await lpRouter.connect(alice).removeLiquidity(lpMinted, 0, 0, dl);
    expect(await pair.balanceOf(alice.address)).to.equal(0n);
    expect(await token.balanceOf(alice.address)).to.be.gt(tokenBefore);
  });

  it("3. SuperXRewardVault EIP-712 验签：领算力收益瞬间按薄饼实时价折算「喜羊羊」0 费发放，防重放 + 领 LP 滚存 USDT", async function () {
    // 先由 Alice 入金 1000 U 给 LP 池注入 80 USDT
    await usdt.connect(alice).approve(await protocol.getAddress(), U(1000));
    const dl = Math.floor(Date.now() / 1000) + 3600;
    const sigSplit = await signReferralSplit(alice.address, U(1000), 0, [], [], dl);
    await protocol.connect(alice).purchaseCompute(U(1000), root.address, 0, [], [], dl, sigSplit);

    // 领取 100 USDT 金本位算力收益（fixedTokenAmount=0 触发链上实时薄饼折算喜羊羊）
    const expectedQuote = await vault.quoteUSDTToToken(U(100));
    expect(expectedQuote).to.be.gt(0n);

    const claimSig = await signClaimVoucher(1001, alice.address, 0, U(100), 0, dl);
    const tokenBefore = await token.balanceOf(alice.address);
    await vault.connect(alice).claim(1001, 0, U(100), 0, (expectedQuote * 99n) / 100n, dl, claimSig);
    expect((await token.balanceOf(alice.address)) - tokenBefore).to.equal(expectedQuote);

    // 重放同一个 claimId 必须拒绝
    await expect(
      vault.connect(alice).claim(1001, 0, U(100), 0, 0, dl, claimSig)
    ).to.be.revertedWithCustomError(vault, "AlreadyClaimed");

    // 领取 LP 每日 50% 滚存 USDT 分红（40 USDT，0 手续费全额到账）
    const lpSig = await signClaimVoucher(2001, alice.address, 1, U(40), U(40), dl);
    const usdtBefore = await usdt.balanceOf(alice.address);
    await vault.connect(alice).claim(2001, 1, U(40), U(40), 0, dl, lpSig);
    expect((await usdt.balanceOf(alice.address)) - usdtBefore).to.equal(U(40));
    expect(await vault.lpDividendPoolUSDT()).to.equal(U(40)); // 剩余 50% 滚存！
  });

  it("4. 管理端调参校验：分流比例和必须等于 10000 bps + 单日提现熔断生效", async function () {
    await expect(protocol.setSplitBps(5000, 2000, 800, 800, 400)).to.be.revertedWithCustomError(
      protocol,
      "InvalidSplitSum"
    );
    await protocol.setSplitBps(5800, 2200, 800, 800, 400);
    expect(await protocol.buybackBurnBps()).to.equal(5800n);

    // 测试单日提现熔断
    await vault.setDailyLimits(U(100), U(10));
    const dl = Math.floor(Date.now() / 1000) + 3600;
    const sig = await signClaimVoucher(3001, alice.address, 0, U(100), U(150), dl);
    await expect(
      vault.connect(alice).claim(3001, 0, U(100), U(150), 0, dl, sig)
    ).to.be.revertedWithCustomError(vault, "DailyLimitExceeded");
  });

  it("5. 方式 B（自有喜羊羊矿池钱包）：币留在项目方钱包，approve 授权后用户领币实时从自有钱包划扣", async function () {
    const mineWallet = treasury;
    await token.transfer(mineWallet.address, U(500_000));
    await vault.setRewardMineWallet(mineWallet.address);

    // 未授权时可领储备为 0，领取必须拒绝
    expect(await vault.rewardTokenReserve()).to.equal(0n);
    const dl = Math.floor(Date.now() / 1000) + 3600;
    const sig1 = await signClaimVoucher(4001, alice.address, 0, U(50), U(1000), dl);
    await expect(
      vault.connect(alice).claim(4001, 0, U(50), U(1000), 0, dl, sig1)
    ).to.be.revertedWithCustomError(vault, "InsufficientPoolBalance");

    // 矿池钱包对金库合约做一次 approve 授权后，用户领币直接从矿池钱包划走
    await token.connect(mineWallet).approve(await vault.getAddress(), U(10_000));
    expect(await vault.rewardTokenReserve()).to.equal(U(10_000));

    const mineBefore = await token.balanceOf(mineWallet.address);
    const aliceBefore = await token.balanceOf(alice.address);
    await vault.connect(alice).claim(4001, 0, U(50), U(1000), 0, dl, sig1);
    expect(mineBefore - (await token.balanceOf(mineWallet.address))).to.equal(U(1000));
    expect((await token.balanceOf(alice.address)) - aliceBefore).to.equal(U(1000));
    expect(await vault.rewardTokenReserve()).to.equal(U(9_000));
  });
});
