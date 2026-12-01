// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {IPancakeRouter02} from "./interfaces/IPancakeSwapV2.sol";

/**
 * @title SuperXRewardVault - SuperX AI · 喜羊羊 矿池与 LP 滚存分红金库
 * @notice 职责：
 *  1. 托管项目方预先注入的「喜羊羊」矿池储备（发放算力 1% 静态与 V1~V6 动态，领币瞬间按薄饼实时价折算发放，0% 手续费）。
 *  2. 托管由 SuperXComputeProtocol 实时注入的 8% LP 滚存 USDT 分红池（每日 00:00 50% 滚存发放，90% 本人 + 10% 无门槛直推，0% 手续费）。
 *  3. 托管可能因无路由签名兜底暂存的 4% 直推沉淀 USDT（项目方可提取无上级/烧伤溢出沉淀）。
 *  4. 严格校验后端 Signer 的 EIP-712 防重放凭证 + 单日全网提现熔断上限 + Pausable 应急开关。
 */
contract SuperXRewardVault is EIP712, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum RewardCategory {
        COMPUTE_TOKEN,    // 0: 算力静态/动态金本位折算「喜羊羊」（领取瞬间按薄饼实时价折算或按核定数量发放）
        LP_DIVIDEND_USDT, // 1: LP 每日 50% 滚存分红（90% 本人 + 10% 无门槛直推，直接发 USDT）
        REFERRAL_USDT     // 2: 兜底暂存的 4% 直推奖励（直接发 USDT）
    }

    bytes32 public constant CLAIM_TYPEHASH = keccak256(
        "ClaimVoucher(uint256 claimId,address user,uint8 category,uint256 usdAmount,uint256 fixedTokenAmount,uint256 deadline)"
    );

    IERC20 public immutable usdt;
    IERC20 public immutable rewardToken; // 蝴蝶平台发射的「喜羊羊」合约地址
    IPancakeRouter02 public immutable pancakeRouter;
    address public immutable wbnb;

    address public signer;
    address public computeProtocol;
    /// @notice 项目方自有喜羊羊矿池钱包（设置后领币直接通过 approve 授权从该钱包 transferFrom 发放，无需提前转币进合约）
    address public rewardMineWallet;

    uint256 public lpDividendPoolUSDT;
    uint256 public referralReserveUSDT;

    uint256 public totalClaimedRewardToken;
    uint256 public totalClaimedLPUSDT;
    uint256 public totalClaimedReferralUSDT;

    /// @notice 单日全网最高提现熔断上限（0 表示不限）
    uint256 public dailyLimitToken;
    uint256 public dailyLimitUSDT;
    mapping(uint256 => uint256) public dailySpentToken;
    mapping(uint256 => uint256) public dailySpentUSDT;

    /// @notice 防重放：已领取 claimId 记录
    mapping(uint256 => bool) public claimedIds;

    event SignerUpdated(address indexed oldSigner, address indexed newSigner);
    event ComputeProtocolUpdated(address indexed oldProtocol, address indexed newProtocol);
    event RewardMineWalletUpdated(address indexed oldWallet, address indexed newWallet);
    event DailyLimitsUpdated(uint256 newLimitToken, uint256 newLimitUSDT);
    event LPDividendDeposited(address indexed from, uint256 amount, uint256 newPoolBalance);
    event ReferralReserveDeposited(address indexed from, uint256 amount, uint256 newPoolBalance);
    event RewardTokenFunded(address indexed from, uint256 amount);
    event RewardClaimed(
        uint256 indexed claimId,
        address indexed user,
        RewardCategory indexed category,
        uint256 usdAmount,
        uint256 payoutAmount
    );
    event UnallocatedReferralWithdrawn(address indexed to, uint256 amount);

    error ZeroAddress();
    error ZeroAmount();
    error OnlyComputeProtocol();
    error AlreadyClaimed(uint256 claimId);
    error VoucherExpired(uint256 deadline, uint256 currentTime);
    error InvalidSignature();
    error InvalidCategory();
    error InsufficientPoolBalance(uint256 requested, uint256 available);
    error DailyLimitExceeded(uint256 requested, uint256 remaining);
    error SlippageExceeded(uint256 actualOut, uint256 minOut);

    constructor(
        address usdt_,
        address rewardToken_,
        address router_,
        address signer_
    ) EIP712("SuperXRewardVault", "1") Ownable(msg.sender) {
        if (usdt_ == address(0) || rewardToken_ == address(0) || router_ == address(0) || signer_ == address(0)) {
            revert ZeroAddress();
        }
        usdt = IERC20(usdt_);
        rewardToken = IERC20(rewardToken_);
        pancakeRouter = IPancakeRouter02(router_);
        wbnb = IPancakeRouter02(router_).WETH();
        signer = signer_;

        dailyLimitToken = 50_000_000 * 1e18;
        dailyLimitUSDT = 500_000 * 1e18;
    }

    modifier onlyProtocol() {
        if (msg.sender != computeProtocol) revert OnlyComputeProtocol();
        _;
    }

    // ==================== 资金注入口 ====================

    function depositProtocolFunds(uint256 lpAmountUSDT, uint256 referralAmountUSDT) external onlyProtocol nonReentrant {
        uint256 total = lpAmountUSDT + referralAmountUSDT;
        if (total == 0) revert ZeroAmount();

        usdt.safeTransferFrom(msg.sender, address(this), total);

        if (lpAmountUSDT > 0) {
            lpDividendPoolUSDT += lpAmountUSDT;
            emit LPDividendDeposited(msg.sender, lpAmountUSDT, lpDividendPoolUSDT);
        }
        if (referralAmountUSDT > 0) {
            referralReserveUSDT += referralAmountUSDT;
            emit ReferralReserveDeposited(msg.sender, referralAmountUSDT, referralReserveUSDT);
        }
    }

    /// @notice 项目方或任何人向矿池储备注入「喜羊羊」代币
    function fundRewardToken(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 beforeBal = rewardToken.balanceOf(address(this));
        rewardToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 actualReceived = rewardToken.balanceOf(address(this)) - beforeBal;
        emit RewardTokenFunded(msg.sender, actualReceived);
    }

    /// @notice 外部额外补充 LP 滚存分红池 USDT
    function fundLPDividendUSDT(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        usdt.safeTransferFrom(msg.sender, address(this), amount);
        lpDividendPoolUSDT += amount;
        emit LPDividendDeposited(msg.sender, amount, lpDividendPoolUSDT);
    }

    // ==================== 核心 EIP-712 验签领奖（0% 手续费） ====================

    /**
     * @notice 用户凭后端签发的 EIP-712 凭证领奖（0% 手续费）
     * @param claimId 唯一领奖单号（防重放）
     * @param category 0=算力金本位喜羊羊，1=LP分红/LP直推USDT，2=兜底直推USDT
     * @param usdAmount 美金记账金额（18 位精度）
     * @param fixedTokenAmount 若 category=0 且 fixedTokenAmount==0，则合约在领币瞬间按薄饼实时价折算等值「喜羊羊」发放
     * @param minTokenOut 链上实时折算时的滑点保护下限
     * @param deadline 凭证过期时间戳
     * @param signature 后端 Signer 的 EIP-712 签名
     */
    function claim(
        uint256 claimId,
        RewardCategory category,
        uint256 usdAmount,
        uint256 fixedTokenAmount,
        uint256 minTokenOut,
        uint256 deadline,
        bytes calldata signature
    ) external whenNotPaused nonReentrant {
        if (claimedIds[claimId]) revert AlreadyClaimed(claimId);
        if (block.timestamp > deadline) revert VoucherExpired(deadline, block.timestamp);
        if (usdAmount == 0 && fixedTokenAmount == 0) revert ZeroAmount();

        bytes32 structHash = keccak256(
            abi.encode(CLAIM_TYPEHASH, claimId, msg.sender, uint8(category), usdAmount, fixedTokenAmount, deadline)
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, signature);
        if (recovered != signer) revert InvalidSignature();

        claimedIds[claimId] = true;
        uint256 dayBucket = block.timestamp / 1 days;

        if (category == RewardCategory.COMPUTE_TOKEN) {
            uint256 payoutToken = fixedTokenAmount > 0 ? fixedTokenAmount : quoteUSDTToToken(usdAmount);
            if (payoutToken == 0) revert ZeroAmount();
            if (payoutToken < minTokenOut) revert SlippageExceeded(payoutToken, minTokenOut);

            _checkDailyLimitToken(dayBucket, payoutToken);

            uint256 available = rewardTokenReserve();
            if (payoutToken > available) revert InsufficientPoolBalance(payoutToken, available);

            totalClaimedRewardToken += payoutToken;
            if (rewardMineWallet != address(0)) {
                rewardToken.safeTransferFrom(rewardMineWallet, msg.sender, payoutToken);
            } else {
                rewardToken.safeTransfer(msg.sender, payoutToken);
            }

            emit RewardClaimed(claimId, msg.sender, category, usdAmount, payoutToken);
        } else if (category == RewardCategory.LP_DIVIDEND_USDT) {
            uint256 payoutUSDT = fixedTokenAmount > 0 ? fixedTokenAmount : usdAmount;
            if (payoutUSDT == 0) revert ZeroAmount();

            _checkDailyLimitUSDT(dayBucket, payoutUSDT);
            if (payoutUSDT > lpDividendPoolUSDT) revert InsufficientPoolBalance(payoutUSDT, lpDividendPoolUSDT);

            lpDividendPoolUSDT -= payoutUSDT;
            totalClaimedLPUSDT += payoutUSDT;
            usdt.safeTransfer(msg.sender, payoutUSDT);

            emit RewardClaimed(claimId, msg.sender, category, usdAmount, payoutUSDT);
        } else if (category == RewardCategory.REFERRAL_USDT) {
            uint256 payoutUSDT = fixedTokenAmount > 0 ? fixedTokenAmount : usdAmount;
            if (payoutUSDT == 0) revert ZeroAmount();

            _checkDailyLimitUSDT(dayBucket, payoutUSDT);
            if (payoutUSDT > referralReserveUSDT) revert InsufficientPoolBalance(payoutUSDT, referralReserveUSDT);

            referralReserveUSDT -= payoutUSDT;
            totalClaimedReferralUSDT += payoutUSDT;
            usdt.safeTransfer(msg.sender, payoutUSDT);

            emit RewardClaimed(claimId, msg.sender, category, usdAmount, payoutUSDT);
        } else {
            revert InvalidCategory();
        }
    }

    // ==================== 链上实时价格折算（USDT → WBNB → 喜羊羊） ====================

    function quoteUSDTToToken(uint256 usdtAmount) public view returns (uint256) {
        if (usdtAmount == 0) return 0;
        address[] memory path = new address[](3);
        path[0] = address(usdt);
        path[1] = wbnb;
        path[2] = address(rewardToken);
        uint256[] memory amounts = pancakeRouter.getAmountsOut(usdtAmount, path);
        return amounts[2];
    }

    function rewardTokenReserve() public view returns (uint256) {
        if (rewardMineWallet != address(0)) {
            uint256 bal = rewardToken.balanceOf(rewardMineWallet);
            uint256 allow = rewardToken.allowance(rewardMineWallet, address(this));
            return bal < allow ? bal : allow;
        }
        return rewardToken.balanceOf(address(this));
    }

    // ==================== 管理员风控配置 ====================

    /// @notice 设置/更换项目方自有矿池钱包（设为 address(0) 则切回合约自身余额模式）
    function setRewardMineWallet(address newMineWallet) external onlyOwner {
        address old = rewardMineWallet;
        rewardMineWallet = newMineWallet;
        emit RewardMineWalletUpdated(old, newMineWallet);
    }

    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        address old = signer;
        signer = newSigner;
        emit SignerUpdated(old, newSigner);
    }

    function setComputeProtocol(address newProtocol) external onlyOwner {
        if (newProtocol == address(0)) revert ZeroAddress();
        address old = computeProtocol;
        computeProtocol = newProtocol;
        emit ComputeProtocolUpdated(old, newProtocol);
    }

    function setDailyLimits(uint256 newLimitToken, uint256 newLimitUSDT) external onlyOwner {
        dailyLimitToken = newLimitToken;
        dailyLimitUSDT = newLimitUSDT;
        emit DailyLimitsUpdated(newLimitToken, newLimitUSDT);
    }

    /// @notice 提取无上级/烧伤溢出的直推沉淀 USDT（严格不触碰 LP 滚存分红池）
    function withdrawUnallocatedReferralUSDT(address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (amount > referralReserveUSDT) revert InsufficientPoolBalance(amount, referralReserveUSDT);

        referralReserveUSDT -= amount;
        usdt.safeTransfer(to, amount);
        emit UnallocatedReferralWithdrawn(to, amount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function _checkDailyLimitToken(uint256 dayBucket, uint256 amount) internal {
        if (dailyLimitToken == 0) return;
        uint256 spent = dailySpentToken[dayBucket];
        if (spent + amount > dailyLimitToken) {
            revert DailyLimitExceeded(amount, dailyLimitToken - spent);
        }
        dailySpentToken[dayBucket] = spent + amount;
    }

    function _checkDailyLimitUSDT(uint256 dayBucket, uint256 amount) internal {
        if (dailyLimitUSDT == 0) return;
        uint256 spent = dailySpentUSDT[dayBucket];
        if (spent + amount > dailyLimitUSDT) {
            revert DailyLimitExceeded(amount, dailyLimitUSDT - spent);
        }
        dailySpentUSDT[dayBucket] = spent + amount;
    }
}
