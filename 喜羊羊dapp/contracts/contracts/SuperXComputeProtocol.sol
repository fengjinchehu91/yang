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
import {SuperXRewardVault} from "./SuperXRewardVault.sol";

/**
 * @title SuperXComputeProtocol - SuperX AI · 喜羊羊 算力主入口与 100% 链上资金路由合约
 * @notice 核心特性：
 *  1. 兼容蝴蝶平台发射的 2% 税「喜羊羊」代币（发射后填入地址即可运行）。
 *  2. 全站推荐关系链上永久绑定（算力 + LP 共用，支持自动归属官方创世根节点）。
 *  3. USDT 自由入场（默认 ≥ 200 USDT，可调）同笔交易自动拆分：
 *     - 60% 自动买币打入黑洞销毁（USDT → WBNB → 喜羊羊 → 0x...dEaD，支持税币与滑点保护）
 *     - 20% 实时转入国库池钱包（USDT）
 *     -  8% 实时注入 SuperXRewardVault 的 LP 滚存分红池（USDT）
 *     -  8% 实时转入团队自由支配沉淀钱包（USDT）
 *     -  4% 直推奖励：校验后端实时分账签名后，在入场同笔链上交易中直接将 USDT 秒打入合格上级钱包
 *          （严格执行 ≥ 200 U、3 倍出局上限与烧伤上推；溢出或无合格上级部分同笔交易直接进入沉淀钱包；
 *            若调用方未附带签名则自动兜底转入金库直推池，绝不卡死用户入场！）
 *  4. 管理员可安全调整 60/20/8/8/4 分流比例（合约强制校验 5 项总和 == 10000 bps）。
 */
contract SuperXComputeProtocol is EIP712, Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant OUT_MULTIPLIER = 3;
    address public constant DEAD_ADDRESS = 0x000000000000000000000000000000000000dEaD;

    bytes32 public constant REFERRAL_SPLIT_TYPEHASH = keccak256(
        "ReferralSplit(address buyer,uint256 amountUSDT,uint256 nonce,bytes32 payoutsHash,uint256 deadline)"
    );

    IERC20 public immutable usdt;
    IERC20 public immutable rewardToken; // 蝴蝶平台发射的「喜羊羊」合约地址
    IPancakeRouter02 public immutable pancakeRouter;
    address public immutable wbnb;
    SuperXRewardVault public immutable rewardVault;

    /// @notice 创世根地址、国库钱包、团队沉淀钱包、直推溢出沉淀钱包、分账签名者
    address public rootAccount;
    address public treasuryWallet;
    address public teamPoolWallet;
    address public referralFallbackWallet;
    address public routeSigner;

    /// @notice 管理员授权的 LP 路由合约（可替用户原子绑定推荐关系）
    address public lpRouter;

    /// @notice 资金分流比例（默认 6000 / 2000 / 800 / 800 / 400，总和锁死 10000）
    uint256 public buybackBurnBps = 6_000;
    uint256 public treasuryBps = 2_000;
    uint256 public lpPoolBps = 800;
    uint256 public teamPoolBps = 800;
    uint256 public referralBps = 400;

    /// @notice 最低起投门槛（默认 200 USDT，可调）
    uint256 public minDepositUSDT = 200 * 1e18;

    /// @notice 全站统一推荐绑定关系
    mapping(address => address) public referrerOf;
    mapping(address => bool) public isRegistered;
    mapping(address => uint256) public directReferralCount;

    /// @notice 防止分账签名重放的用户入场 nonce
    mapping(address => uint256) public depositNonces;

    struct ComputeOrder {
        uint256 orderId;
        address user;
        uint256 principalUSDT;
        uint256 maxOutUSDT;
        uint256 createdAt;
    }

    uint256 public nextOrderId = 1;
    mapping(uint256 => ComputeOrder) public orders;
    mapping(address => uint256[]) private _userOrderIds;

    /// @notice 链上公开全局统计
    uint256 public totalDepositedUSDT;
    uint256 public totalBuybackSpentUSDT;
    uint256 public totalTokensBurnedByProtocol;
    uint256 public totalTreasuryUSDT;
    uint256 public totalLPPoolUSDT;
    uint256 public totalTeamPoolUSDT;
    uint256 public totalReferralDirectPaidUSDT;
    uint256 public totalReferralOverflowUSDT;

    event ReferrerBound(address indexed user, address indexed referrer, uint256 timestamp);
    event ComputeOrderCreated(
        uint256 indexed orderId,
        address indexed user,
        address indexed referrer,
        uint256 amountUSDT,
        uint256 maxOutUSDT,
        uint256 tokensBurned,
        uint256 timestamp
    );
    event ProtocolSplitExecuted(
        uint256 indexed orderId,
        uint256 buybackUSDT,
        uint256 tokensBurned,
        uint256 treasuryUSDT,
        uint256 lpPoolUSDT,
        uint256 teamPoolUSDT,
        uint256 referralUSDT
    );
    event InstantReferralPaid(uint256 indexed orderId, address indexed recipient, uint256 amountUSDT);
    event ReferralOverflowCollected(uint256 indexed orderId, address indexed wallet, uint256 amountUSDT);
    event SplitBpsUpdated(uint256 buybackBps, uint256 treasuryBps, uint256 lpBps, uint256 teamBps, uint256 referralBps);
    event WalletsUpdated(address treasuryWallet, address teamPoolWallet, address referralFallbackWallet);
    event MinDepositUpdated(uint256 oldAmount, uint256 newAmount);
    event RouteSignerUpdated(address indexed oldSigner, address indexed newSigner);
    event LPRouterUpdated(address indexed oldRouter, address indexed newRouter);

    error ZeroAddress();
    error InvalidReferrer();
    error AlreadyBound();
    error SelfReferralNotAllowed();
    error CircularReferralDetected();
    error OnlyLPRouter();
    error DepositBelowMinimum(uint256 provided, uint256 minimum);
    error InvalidSplitSum(uint256 totalBps);
    error SlippageTooHigh(uint256 burned, uint256 minOut);
    error InvalidPayoutArray();
    error ReferralPayoutExceedsBudget(uint256 totalPayout, uint256 budget);
    error RouteSignatureExpired(uint256 deadline, uint256 currentTime);
    error InvalidRouteSignature();

    constructor(
        address usdt_,
        address rewardToken_,
        address router_,
        address rewardVault_,
        address rootAccount_,
        address treasuryWallet_,
        address teamPoolWallet_,
        address referralFallbackWallet_,
        address routeSigner_
    ) EIP712("SuperXComputeProtocol", "1") Ownable(msg.sender) {
        if (
            usdt_ == address(0) ||
            rewardToken_ == address(0) ||
            router_ == address(0) ||
            rewardVault_ == address(0) ||
            rootAccount_ == address(0) ||
            treasuryWallet_ == address(0) ||
            teamPoolWallet_ == address(0) ||
            referralFallbackWallet_ == address(0) ||
            routeSigner_ == address(0)
        ) {
            revert ZeroAddress();
        }

        usdt = IERC20(usdt_);
        rewardToken = IERC20(rewardToken_);
        pancakeRouter = IPancakeRouter02(router_);
        wbnb = IPancakeRouter02(router_).WETH();
        rewardVault = SuperXRewardVault(rewardVault_);

        rootAccount = rootAccount_;
        treasuryWallet = treasuryWallet_;
        teamPoolWallet = teamPoolWallet_;
        referralFallbackWallet = referralFallbackWallet_;
        routeSigner = routeSigner_;

        isRegistered[rootAccount_] = true;
    }

    // ==================== 全站统一推荐关系绑定 ====================

    function bindReferrer(address referrer) public whenNotPaused {
        _bindReferrerFor(msg.sender, referrer);
    }

    /// @notice 供 SuperXLPRouter 在用户站内一键加 LP 时顺手完成推荐绑定（必须先绑定或提供有效已注册推荐人）
    function bindReferrerFromLPRouter(address user, address referrer) external whenNotPaused {
        if (msg.sender != lpRouter) revert OnlyLPRouter();
        if (isRegistered[user]) return;
        _bindReferrerFor(user, referrer);
    }

    function _bindReferrerFor(address user, address referrer) internal {
        if (isRegistered[user]) revert AlreadyBound();
        if (referrer == address(0)) revert ZeroAddress();
        if (referrer == user) revert SelfReferralNotAllowed();
        if (!isRegistered[referrer]) revert InvalidReferrer();

        address cursor = referrerOf[referrer];
        uint256 depth = 0;
        while (cursor != address(0) && depth < 64) {
            if (cursor == user) revert CircularReferralDetected();
            cursor = referrerOf[cursor];
            unchecked {
                ++depth;
            }
        }

        isRegistered[user] = true;
        referrerOf[user] = referrer;
        directReferralCount[referrer] += 1;

        emit ReferrerBound(user, referrer, block.timestamp);
    }

    // ==================== 算力 USDT 自由入场（60/20/8/8/4 + 4% 直推秒到账 USDT） ====================

    /**
     * @notice 购买算力创建独立 3 倍出局订单
     * @param amountUSDT 入场 USDT 金额（≥ minDepositUSDT）
     * @param referrer 推荐人地址（未绑定时有效，传 address(0) 默认归属创世根地址）
     * @param minBurnOut 60% 买币销毁的滑点保护下限（全兼容蝴蝶 2% 税币）
     * @param refRecipients 后端实时核算的 4% 直推秒到账接收地址列表（支持大单顶出局烧伤上推多段拆分）
     * @param refAmounts 对应每个地址秒到账的 USDT 金额列表（总和 ≤ 4% 预算，剩余溢出直接进沉淀钱包）
     * @param deadline 路由签名过期时间（若 signature 为空则走兜底转入金库直推池）
     * @param routeSignature 后端 routeSigner 对分账列表的 EIP-712 签名
     */
    function purchaseCompute(
        uint256 amountUSDT,
        address referrer,
        uint256 minBurnOut,
        address[] calldata refRecipients,
        uint256[] calldata refAmounts,
        uint256 deadline,
        bytes calldata routeSignature
    ) external whenNotPaused nonReentrant returns (uint256 orderId) {
        if (amountUSDT < minDepositUSDT) {
            revert DepositBelowMinimum(amountUSDT, minDepositUSDT);
        }

        if (!isRegistered[msg.sender]) {
            _bindReferrerFor(msg.sender, referrer);
        }

        // 1. 划转用户全部入场 USDT
        usdt.safeTransferFrom(msg.sender, address(this), amountUSDT);

        // 2. 精确按配置拆分 60% / 20% / 8% / 8% / 4%（1 wei 级尾差归国库，确保 100% 分配）
        uint256 buybackUSDT = (amountUSDT * buybackBurnBps) / BPS_DENOMINATOR;
        uint256 lpPoolUSDT = (amountUSDT * lpPoolBps) / BPS_DENOMINATOR;
        uint256 teamPoolUSDT = (amountUSDT * teamPoolBps) / BPS_DENOMINATOR;
        uint256 referralUSDT = (amountUSDT * referralBps) / BPS_DENOMINATOR;
        uint256 treasuryUSDT = amountUSDT - buybackUSDT - lpPoolUSDT - teamPoolUSDT - referralUSDT;

        // 3. 60% 自动买币打入黑洞销毁（全兼容 2% 税币）
        uint256 tokensBurned = buybackUSDT > 0 ? _buybackAndBurn(buybackUSDT, minBurnOut) : 0;

        // 4. 20% 实时转国库，8% 实时转团队自由支配沉淀池
        if (treasuryUSDT > 0) {
            usdt.safeTransfer(treasuryWallet, treasuryUSDT);
        }
        if (teamPoolUSDT > 0) {
            usdt.safeTransfer(teamPoolWallet, teamPoolUSDT);
        }

        // 5. 创建独立订单存证
        orderId = nextOrderId++;
        uint256 maxOutUSDT = amountUSDT * OUT_MULTIPLIER;
        orders[orderId] = ComputeOrder({
            orderId: orderId,
            user: msg.sender,
            principalUSDT: amountUSDT,
            maxOutUSDT: maxOutUSDT,
            createdAt: block.timestamp
        });
        _userOrderIds[msg.sender].push(orderId);

        // 6. 处理 4% 直推 USDT（带签名则同笔链上交易秒到合格上级钱包，溢出进沉淀；无签名则兜底入 Vault）
        uint256 referralToVault = 0;
        if (referralUSDT > 0) {
            if (routeSignature.length > 0) {
                _executeInstantReferralPayout(
                    orderId,
                    msg.sender,
                    amountUSDT,
                    referralUSDT,
                    refRecipients,
                    refAmounts,
                    deadline,
                    routeSignature
                );
            } else {
                referralToVault = referralUSDT;
            }
        }

        // 7. 注入 8% LP 滚存分红池（及可能兜底的直推池）到 SuperXRewardVault
        uint256 vaultTotal = lpPoolUSDT + referralToVault;
        if (vaultTotal > 0) {
            usdt.forceApprove(address(rewardVault), vaultTotal);
            rewardVault.depositProtocolFunds(lpPoolUSDT, referralToVault);
        }

        // 8. 累加全网链上看板统计
        totalDepositedUSDT += amountUSDT;
        totalBuybackSpentUSDT += buybackUSDT;
        totalTokensBurnedByProtocol += tokensBurned;
        totalTreasuryUSDT += treasuryUSDT;
        totalLPPoolUSDT += lpPoolUSDT;
        totalTeamPoolUSDT += teamPoolUSDT;

        emit ProtocolSplitExecuted(
            orderId,
            buybackUSDT,
            tokensBurned,
            treasuryUSDT,
            lpPoolUSDT,
            teamPoolUSDT,
            referralUSDT
        );

        emit ComputeOrderCreated(
            orderId,
            msg.sender,
            referrerOf[msg.sender],
            amountUSDT,
            maxOutUSDT,
            tokensBurned,
            block.timestamp
        );
    }

    function _executeInstantReferralPayout(
        uint256 orderId,
        address buyer,
        uint256 amountUSDT,
        uint256 referralBudget,
        address[] calldata recipients,
        uint256[] calldata amounts,
        uint256 deadline,
        bytes calldata signature
    ) internal {
        if (recipients.length != amounts.length) revert InvalidPayoutArray();
        if (block.timestamp > deadline) revert RouteSignatureExpired(deadline, block.timestamp);

        uint256 nonce = depositNonces[buyer]++;
        bytes32 payoutsHash = keccak256(abi.encode(recipients, amounts));
        bytes32 structHash = keccak256(
            abi.encode(REFERRAL_SPLIT_TYPEHASH, buyer, amountUSDT, nonce, payoutsHash, deadline)
        );
        address recovered = ECDSA.recover(_hashTypedDataV4(structHash), signature);
        if (recovered != routeSigner) revert InvalidRouteSignature();

        uint256 paidTotal = 0;
        uint256 len = recipients.length;
        for (uint256 i = 0; i < len; ) {
            address to = recipients[i];
            uint256 amt = amounts[i];
            if (to == address(0)) revert ZeroAddress();
            if (amt > 0) {
                paidTotal += amt;
                if (paidTotal > referralBudget) revert ReferralPayoutExceedsBudget(paidTotal, referralBudget);
                usdt.safeTransfer(to, amt);
                totalReferralDirectPaidUSDT += amt;
                emit InstantReferralPaid(orderId, to, amt);
            }
            unchecked {
                ++i;
            }
        }

        // 烧伤溢出或无合格上级的剩余 USDT，同笔交易自动进入沉淀钱包
        uint256 overflow = referralBudget - paidTotal;
        if (overflow > 0) {
            usdt.safeTransfer(referralFallbackWallet, overflow);
            totalReferralOverflowUSDT += overflow;
            emit ReferralOverflowCollected(orderId, referralFallbackWallet, overflow);
        }
    }

    function _buybackAndBurn(uint256 usdtAmount, uint256 minBurnOut) internal returns (uint256 burned) {
        usdt.forceApprove(address(pancakeRouter), usdtAmount);

        address[] memory path = new address[](3);
        path[0] = address(usdt);
        path[1] = wbnb;
        path[2] = address(rewardToken);

        uint256 deadBefore = rewardToken.balanceOf(DEAD_ADDRESS);
        pancakeRouter.swapExactTokensForTokensSupportingFeeOnTransferTokens(
            usdtAmount,
            minBurnOut,
            path,
            DEAD_ADDRESS,
            block.timestamp
        );
        burned = rewardToken.balanceOf(DEAD_ADDRESS) - deadBefore;
        if (burned < minBurnOut) {
            revert SlippageTooHigh(burned, minBurnOut);
        }
    }

    // ==================== 链上只读查询 ====================

    function getUserOrderIds(address user) external view returns (uint256[] memory) {
        return _userOrderIds[user];
    }

    function getUserOrderCount(address user) external view returns (uint256) {
        return _userOrderIds[user].length;
    }

    // ==================== 管理员参数调控（/admin 调用） ====================

    function setSplitBps(
        uint256 buybackBps_,
        uint256 treasuryBps_,
        uint256 lpBps_,
        uint256 teamBps_,
        uint256 referralBps_
    ) external onlyOwner {
        uint256 total = buybackBps_ + treasuryBps_ + lpBps_ + teamBps_ + referralBps_;
        if (total != BPS_DENOMINATOR) revert InvalidSplitSum(total);

        buybackBurnBps = buybackBps_;
        treasuryBps = treasuryBps_;
        lpPoolBps = lpBps_;
        teamPoolBps = teamBps_;
        referralBps = referralBps_;

        emit SplitBpsUpdated(buybackBps_, treasuryBps_, lpBps_, teamBps_, referralBps_);
    }

    function setWallets(
        address newTreasuryWallet,
        address newTeamPoolWallet,
        address newReferralFallbackWallet
    ) external onlyOwner {
        if (
            newTreasuryWallet == address(0) ||
            newTeamPoolWallet == address(0) ||
            newReferralFallbackWallet == address(0)
        ) {
            revert ZeroAddress();
        }
        treasuryWallet = newTreasuryWallet;
        teamPoolWallet = newTeamPoolWallet;
        referralFallbackWallet = newReferralFallbackWallet;
        emit WalletsUpdated(newTreasuryWallet, newTeamPoolWallet, newReferralFallbackWallet);
    }

    function setMinDepositUSDT(uint256 newMinDepositUSDT) external onlyOwner {
        uint256 old = minDepositUSDT;
        minDepositUSDT = newMinDepositUSDT;
        emit MinDepositUpdated(old, newMinDepositUSDT);
    }

    function setRouteSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        address old = routeSigner;
        routeSigner = newSigner;
        emit RouteSignerUpdated(old, newSigner);
    }

    function setLPRouter(address newLPRouter) external onlyOwner {
        if (newLPRouter == address(0)) revert ZeroAddress();
        address old = lpRouter;
        lpRouter = newLPRouter;
        emit LPRouterUpdated(old, newLPRouter);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
