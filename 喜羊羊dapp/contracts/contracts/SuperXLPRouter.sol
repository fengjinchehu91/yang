// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IPancakeFactory, IPancakeRouter02} from "./interfaces/IPancakeSwapV2.sol";
import {SuperXComputeProtocol} from "./SuperXComputeProtocol.sol";

/**
 * @title SuperXLPRouter - 非托管「钱包自持 LP」站内一键加/拆池路由（全兼容蝴蝶 2% 税币）
 * @notice 核心特性：
 *  1. 100% 非托管：用户通过本合约输入「喜羊羊 + BNB」一键添加官方 PancakeSwap V2 流动性后，
 *     官方 LP 代币直接发回用户自己钱包（在薄饼 / 驴 Swap / Ave 随时可见、随时可直接赎回！）。
 *  2. 顺手原子完成全站推荐关系绑定，确保用户满 24h 后即可享受每日 00:00 50% 滚存 USDT 分红及 10% 无门槛直推。
 *  3. 支持站内一键拆回「喜羊羊 + BNB」，使用 removeLiquidityETHSupportingFeeOnTransferTokens 全面兼容 2% 税币。
 *  4. 多余未消耗的代币与 BNB 自动原路退还用户，合约不留存任何用户资产。
 */
contract SuperXLPRouter is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable usdt;
    IERC20 public immutable rewardToken; // 蝴蝶发射的「喜羊羊」合约地址
    IPancakeRouter02 public immutable pancakeRouter;
    address public immutable wbnb;
    address public immutable lpPair;
    SuperXComputeProtocol public immutable computeProtocol;

    /// @notice USDT 一键组 LP 最低起投门槛（默认 200 USDT，可由 Owner 调整）
    uint256 public minUSDTZap = 200 * 1e18;

    event LiquidityAddedSelfCustody(
        address indexed user,
        uint256 tokenUsed,
        uint256 bnbUsed,
        uint256 lpMintedToUser,
        uint256 timestamp
    );
    event LiquidityZappedWithUSDT(
        address indexed user,
        uint256 usdtSpent,
        uint256 tokenBought,
        uint256 bnbUsed,
        uint256 lpMintedToUser,
        uint256 timestamp
    );
    event LiquidityRemovedSelfCustody(
        address indexed user,
        uint256 lpBurned,
        uint256 tokenReceived,
        uint256 bnbReceived,
        uint256 timestamp
    );

    error ZeroAddress();
    error ZeroAmount();
    error BelowMinUSDTZap(uint256 provided, uint256 minimum);
    error PairNotCreatedYet();
    error BNBRefundFailed();

    constructor(
        address rewardToken_,
        address router_,
        address computeProtocol_
    ) Ownable(msg.sender) {
        if (rewardToken_ == address(0) || router_ == address(0) || computeProtocol_ == address(0)) {
            revert ZeroAddress();
        }
        rewardToken = IERC20(rewardToken_);
        pancakeRouter = IPancakeRouter02(router_);
        computeProtocol = SuperXComputeProtocol(computeProtocol_);
        usdt = computeProtocol.usdt();

        address factory = pancakeRouter.factory();
        address wbnb_ = pancakeRouter.WETH();
        wbnb = wbnb_;
        address pair = IPancakeFactory(factory).getPair(rewardToken_, wbnb_);
        if (pair == address(0)) revert PairNotCreatedYet();
        lpPair = pair;
    }

    receive() external payable {}

    /**
     * @notice 站内输入「喜羊羊 + BNB」一键加官方薄饼 V2 LP，LP 直接发回用户自己钱包！
     */
    function addLiquidityAndBind(
        uint256 tokenDesired,
        uint256 tokenMin,
        uint256 bnbMin,
        address referrer,
        uint256 deadline
    ) external payable whenNotPaused nonReentrant returns (uint256 tokenUsed, uint256 bnbUsed, uint256 lpMinted) {
        if (tokenDesired == 0 || msg.value == 0) revert ZeroAmount();

        // 若尚未绑定推荐人，原子完成全站推荐绑定
        if (!computeProtocol.isRegistered(msg.sender)) {
            computeProtocol.bindReferrerFromLPRouter(msg.sender, referrer);
        }

        // 转入用户的「喜羊羊」（兼容带税转账，按实际到账计算）
        uint256 tokenBefore = rewardToken.balanceOf(address(this));
        rewardToken.safeTransferFrom(msg.sender, address(this), tokenDesired);
        uint256 actualTokenIn = rewardToken.balanceOf(address(this)) - tokenBefore;

        rewardToken.forceApprove(address(pancakeRouter), actualTokenIn);

        uint256 lpBefore = IERC20(lpPair).balanceOf(msg.sender);

        // 直接将 LP 铸造至 msg.sender（用户自己钱包，非托管！）
        (tokenUsed, bnbUsed, ) = pancakeRouter.addLiquidityETH{value: msg.value}(
            address(rewardToken),
            actualTokenIn,
            tokenMin,
            bnbMin,
            msg.sender,
            deadline
        );
        lpMinted = IERC20(lpPair).balanceOf(msg.sender) - lpBefore;

        // 退还多余未使用的代币与 BNB
        uint256 leftoverToken = rewardToken.balanceOf(address(this)) - tokenBefore;
        if (leftoverToken > 0) {
            rewardToken.safeTransfer(msg.sender, leftoverToken);
        }
        uint256 leftoverBNB = msg.value - bnbUsed;
        if (leftoverBNB > 0) {
            (bool ok, ) = msg.sender.call{value: leftoverBNB}("");
            if (!ok) revert BNBRefundFailed();
        }

        emit LiquidityAddedSelfCustody(msg.sender, tokenUsed, bnbUsed, lpMinted, block.timestamp);
    }

    /**
     * @notice USDT 单币一键自动买币并组建官方薄饼 V2 LP（Zap），LP 直接打入用户自己钱包！
     * @dev 流程：USDT -> 总 BNB -> 一半 BNB 自动买「喜羊羊」(兼容 2% 税) + 一半 BNB 自动组 LP -> LP 直发用户钱包，余量自动退回
     */
    function addLiquidityWithUSDT(
        uint256 usdtAmount,
        uint256 minTotalBnbOut,
        uint256 minTokenBought,
        uint256 tokenMinLP,
        uint256 bnbMinLP,
        address referrer,
        uint256 deadline
    ) external whenNotPaused nonReentrant returns (uint256 tokenUsed, uint256 bnbUsed, uint256 lpMinted) {
        if (usdtAmount == 0) revert ZeroAmount();
        if (usdtAmount < minUSDTZap) revert BelowMinUSDTZap(usdtAmount, minUSDTZap);

        if (!computeProtocol.isRegistered(msg.sender)) {
            computeProtocol.bindReferrerFromLPRouter(msg.sender, referrer);
        }

        // 1. 划转用户 USDT 并一次性兑换为 BNB
        usdt.safeTransferFrom(msg.sender, address(this), usdtAmount);
        usdt.forceApprove(address(pancakeRouter), usdtAmount);

        uint256 bnbBefore = address(this).balance;
        address[] memory pathToBnb = new address[](2);
        pathToBnb[0] = address(usdt);
        pathToBnb[1] = wbnb;
        pancakeRouter.swapExactTokensForETH(
            usdtAmount,
            minTotalBnbOut,
            pathToBnb,
            address(this),
            deadline
        );
        uint256 totalBnb = address(this).balance - bnbBefore;

        // 2. 用一半 BNB 自动买进「喜羊羊」（全面兼容 2% 税币）
        uint256 halfBnbForToken = totalBnb / 2;
        uint256 halfBnbForLP = totalBnb - halfBnbForToken;

        uint256 tokenBefore = rewardToken.balanceOf(address(this));
        address[] memory pathToToken = new address[](2);
        pathToToken[0] = wbnb;
        pathToToken[1] = address(rewardToken);
        pancakeRouter.swapExactETHForTokensSupportingFeeOnTransferTokens{value: halfBnbForToken}(
            minTokenBought,
            pathToToken,
            address(this),
            deadline
        );
        uint256 tokenBought = rewardToken.balanceOf(address(this)) - tokenBefore;

        // 3. 自动组建官方 PancakeSwap V2 LP，直接铸造发回用户钱包（非托管）
        rewardToken.forceApprove(address(pancakeRouter), tokenBought);
        uint256 lpBefore = IERC20(lpPair).balanceOf(msg.sender);

        (tokenUsed, bnbUsed, ) = pancakeRouter.addLiquidityETH{value: halfBnbForLP}(
            address(rewardToken),
            tokenBought,
            tokenMinLP,
            bnbMinLP,
            msg.sender,
            deadline
        );
        lpMinted = IERC20(lpPair).balanceOf(msg.sender) - lpBefore;

        // 4. 自动退还极少量未消耗的「喜羊羊」与 BNB
        uint256 leftoverToken = rewardToken.balanceOf(address(this)) - tokenBefore;
        if (leftoverToken > 0) {
            rewardToken.safeTransfer(msg.sender, leftoverToken);
        }
        uint256 leftoverBNB = halfBnbForLP - bnbUsed;
        if (leftoverBNB > 0) {
            (bool ok, ) = msg.sender.call{value: leftoverBNB}("");
            if (!ok) revert BNBRefundFailed();
        }

        emit LiquidityZappedWithUSDT(msg.sender, usdtAmount, tokenBought, bnbUsed, lpMinted, block.timestamp);
    }

    /**
     * @notice 站内一键将钱包自持 LP 拆回「喜羊羊 + BNB」（全面兼容 2% 税币）
     */
    function removeLiquidity(
        uint256 lpAmount,
        uint256 tokenMin,
        uint256 bnbMin,
        uint256 deadline
    ) external whenNotPaused nonReentrant returns (uint256 tokenReceived, uint256 bnbReceived) {
        if (lpAmount == 0) revert ZeroAmount();

        IERC20(lpPair).safeTransferFrom(msg.sender, address(this), lpAmount);
        IERC20(lpPair).forceApprove(address(pancakeRouter), lpAmount);

        uint256 userTokenBefore = rewardToken.balanceOf(msg.sender);
        uint256 userBNBBefore = msg.sender.balance;

        pancakeRouter.removeLiquidityETHSupportingFeeOnTransferTokens(
            address(rewardToken),
            lpAmount,
            tokenMin,
            bnbMin,
            msg.sender,
            deadline
        );

        tokenReceived = rewardToken.balanceOf(msg.sender) - userTokenBefore;
        bnbReceived = msg.sender.balance - userBNBBefore;

        emit LiquidityRemovedSelfCustody(msg.sender, lpAmount, tokenReceived, bnbReceived, block.timestamp);
    }

    function setMinUSDTZap(uint256 newMinUSDTZap) external onlyOwner {
        minUSDTZap = newMinUSDTZap;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
