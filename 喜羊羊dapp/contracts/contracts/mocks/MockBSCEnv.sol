// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice 模拟 BSC 主网 BEP-20 USDT（18 位精度）
contract MockUSDT is ERC20 {
    constructor() ERC20("Tether USD", "USDT") {
        _mint(msg.sender, 100_000_000 * 1e18);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @notice 模拟 WBNB
contract MockWBNB is ERC20 {
    constructor() ERC20("Wrapped BNB", "WBNB") {}

    receive() external payable {
        deposit();
    }

    function deposit() public payable {
        _mint(msg.sender, msg.value);
    }

    function withdraw(uint256 wad) external {
        _burn(msg.sender, wad);
        (bool ok, ) = msg.sender.call{value: wad}("");
        require(ok, "WBNB: ETH_TRANSFER_FAILED");
    }
}

/// @notice 模拟蝴蝶平台发射的「喜羊羊」代币（带 2% 买卖税、不可加白名单，测试极限兼容性）
contract MockButterflyToken is ERC20 {
    address public pair;
    address public taxCollector;
    uint256 public constant TAX_BPS = 200; // 2%

    constructor(address taxCollector_) ERC20(unicode"喜羊羊", unicode"喜羊羊") {
        taxCollector = taxCollector_;
        _mint(msg.sender, 1_000_000_000 * 1e18);
    }

    function setPair(address pair_) external {
        pair = pair_;
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from == address(0) || to == address(0) || value == 0 || pair == address(0)) {
            super._update(from, to, value);
            return;
        }
        bool isDexTrade = (from == pair || to == pair);
        if (isDexTrade && from != taxCollector && to != taxCollector) {
            uint256 fee = (value * TAX_BPS) / 10_000;
            super._update(from, taxCollector, fee);
            super._update(from, to, value - fee);
            return;
        }
        super._update(from, to, value);
    }
}

/// @notice 高保真 PancakeSwap V2 Pair（本身也是标准 ERC-20 LP 代币！）
contract MockPancakePair is ERC20 {
    address public token0;
    address public token1;

    uint112 private reserve0;
    uint112 private reserve1;
    uint32 private blockTimestampLast;

    constructor(address _token0, address _token1) ERC20("Pancake LPs", "Cake-LP") {
        token0 = _token0;
        token1 = _token1;
    }

    function getReserves() external view returns (uint112, uint112, uint32) {
        return (reserve0, reserve1, blockTimestampLast);
    }

    function _update(uint256 balance0, uint256 balance1) private {
        reserve0 = uint112(balance0);
        reserve1 = uint112(balance1);
        blockTimestampLast = uint32(block.timestamp);
    }

    function mintLP(address to) external returns (uint256 liquidity) {
        uint256 balance0 = IERC20(token0).balanceOf(address(this));
        uint256 balance1 = IERC20(token1).balanceOf(address(this));
        uint256 amount0 = balance0 - reserve0;
        uint256 amount1 = balance1 - reserve1;

        uint256 _totalSupply = totalSupply();
        if (_totalSupply == 0) {
            liquidity = _sqrt(amount0 * amount1);
        } else {
            uint256 l0 = (amount0 * _totalSupply) / reserve0;
            uint256 l1 = (amount1 * _totalSupply) / reserve1;
            liquidity = l0 < l1 ? l0 : l1;
        }
        require(liquidity > 0, "Pair: INSUFFICIENT_LIQUIDITY_MINTED");
        _mint(to, liquidity);
        _update(balance0, balance1);
    }

    function burnLP(address to) external returns (uint256 amount0, uint256 amount1) {
        uint256 balance0 = IERC20(token0).balanceOf(address(this));
        uint256 balance1 = IERC20(token1).balanceOf(address(this));
        uint256 liquidity = balanceOf(address(this));
        uint256 _totalSupply = totalSupply();

        amount0 = (liquidity * balance0) / _totalSupply;
        amount1 = (liquidity * balance1) / _totalSupply;
        require(amount0 > 0 && amount1 > 0, "Pair: INSUFFICIENT_LIQUIDITY_BURNED");

        _burn(address(this), liquidity);
        require(IERC20(token0).transfer(to, amount0), "Pair: T0_FAIL");
        require(IERC20(token1).transfer(to, amount1), "Pair: T1_FAIL");

        _update(IERC20(token0).balanceOf(address(this)), IERC20(token1).balanceOf(address(this)));
    }

    function swap(uint256 amount0Out, uint256 amount1Out, address to) external {
        require(amount0Out > 0 || amount1Out > 0, "Pair: INSUFFICIENT_OUT");
        (uint112 _r0, uint112 _r1) = (reserve0, reserve1);
        require(amount0Out < _r0 && amount1Out < _r1, "Pair: INSUFFICIENT_LIQ");

        if (amount0Out > 0) require(IERC20(token0).transfer(to, amount0Out), "Pair: T0_FAIL");
        if (amount1Out > 0) require(IERC20(token1).transfer(to, amount1Out), "Pair: T1_FAIL");

        uint256 b0 = IERC20(token0).balanceOf(address(this));
        uint256 b1 = IERC20(token1).balanceOf(address(this));
        _update(b0, b1);
    }

    function _sqrt(uint256 y) internal pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }
}

contract MockPancakeFactory {
    mapping(address => mapping(address => address)) public getPair;

    function createPair(address tokenA, address tokenB) external returns (address pair) {
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        require(getPair[token0][token1] == address(0), "Factory: EXISTS");
        pair = address(new MockPancakePair(token0, token1));
        getPair[token0][token1] = pair;
        getPair[token1][token0] = pair;
    }
}

/// @notice 高保真 PancakeSwap V2 Router（支持多跳 SupportingFeeOnTransferTokens 与加/拆 LP）
contract MockPancakeRouter {
    address public immutable factory;
    address public immutable WETH;

    constructor(address _factory, address _wbnb) {
        factory = _factory;
        WETH = _wbnb;
    }

    receive() external payable {}

    function addLiquidity(
        address tokenA,
        address tokenB,
        uint256 amountADesired,
        uint256 amountBDesired,
        uint256,
        uint256,
        address to,
        uint256 deadline
    ) external returns (uint256 amountA, uint256 amountB, uint256 liquidity) {
        require(deadline >= block.timestamp, "Router: EXPIRED");
        address pair = MockPancakeFactory(factory).getPair(tokenA, tokenB);
        if (pair == address(0)) {
            pair = MockPancakeFactory(factory).createPair(tokenA, tokenB);
        }
        require(IERC20(tokenA).transferFrom(msg.sender, pair, amountADesired), "Router: TA_FAIL");
        require(IERC20(tokenB).transferFrom(msg.sender, pair, amountBDesired), "Router: TB_FAIL");
        liquidity = MockPancakePair(pair).mintLP(to);
        return (amountADesired, amountBDesired, liquidity);
    }

    function addLiquidityETH(
        address token,
        uint256 amountTokenDesired,
        uint256,
        uint256,
        address to,
        uint256 deadline
    ) external payable returns (uint256 amountToken, uint256 amountETH, uint256 liquidity) {
        require(deadline >= block.timestamp, "Router: EXPIRED");
        address pair = MockPancakeFactory(factory).getPair(token, WETH);
        if (pair == address(0)) {
            pair = MockPancakeFactory(factory).createPair(token, WETH);
        }
        require(IERC20(token).transferFrom(msg.sender, pair, amountTokenDesired), "Router: TOKEN_FAIL");
        MockWBNB(payable(WETH)).deposit{value: msg.value}();
        require(IERC20(WETH).transfer(pair, msg.value), "Router: WBNB_FAIL");
        liquidity = MockPancakePair(pair).mintLP(to);
        return (amountTokenDesired, msg.value, liquidity);
    }

    function removeLiquidityETHSupportingFeeOnTransferTokens(
        address token,
        uint256 liquidity,
        uint256 amountTokenMin,
        uint256 amountETHMin,
        address to,
        uint256 deadline
    ) external returns (uint256 amountETH) {
        require(deadline >= block.timestamp, "Router: EXPIRED");
        address pair = MockPancakeFactory(factory).getPair(token, WETH);
        require(pair != address(0), "Router: NO_PAIR");

        require(IERC20(pair).transferFrom(msg.sender, pair, liquidity), "Router: LP_FAIL");
        uint256 tokenBefore = IERC20(token).balanceOf(to);
        (uint256 a0, uint256 a1) = MockPancakePair(pair).burnLP(address(this));

        address token0 = MockPancakePair(pair).token0();
        uint256 tokenAmt = token == token0 ? a0 : a1;
        amountETH = token == token0 ? a1 : a0;

        // 将代币转给目标地址，将 WBNB 拆成 BNB 发给目标地址
        uint256 actualTokenBal = IERC20(token).balanceOf(address(this));
        uint256 sendToken = tokenAmt > actualTokenBal ? actualTokenBal : tokenAmt;
        require(IERC20(token).transfer(to, sendToken), "Router: SEND_TOKEN_FAIL");
        uint256 tokenReceived = IERC20(token).balanceOf(to) - tokenBefore;
        require(tokenReceived >= amountTokenMin, "Router: INSUFFICIENT_TOKEN");

        require(amountETH >= amountETHMin, "Router: INSUFFICIENT_ETH");
        MockWBNB(payable(WETH)).withdraw(amountETH);
        (bool ok, ) = to.call{value: amountETH}("");
        require(ok, "Router: ETH_SEND_FAIL");
    }

    function swapExactTokensForTokensSupportingFeeOnTransferTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external {
        require(deadline >= block.timestamp, "Router: EXPIRED");
        require(path.length >= 2, "Router: INVALID_PATH");

        address firstPair = MockPancakeFactory(factory).getPair(path[0], path[1]);
        require(firstPair != address(0), "Router: NO_PAIR");
        require(IERC20(path[0]).transferFrom(msg.sender, firstPair, amountIn), "Router: TRANSFER_FAIL");

        address lastToken = path[path.length - 1];
        uint256 balanceBefore = IERC20(lastToken).balanceOf(to);

        for (uint256 i = 0; i < path.length - 1; i++) {
            address input = path[i];
            address output = path[i + 1];
            address pair = MockPancakeFactory(factory).getPair(input, output);
            address recipient = i < path.length - 2 ? MockPancakeFactory(factory).getPair(output, path[i + 2]) : to;
            _swapHop(pair, input, recipient);
        }

        uint256 amountOut = IERC20(lastToken).balanceOf(to) - balanceBefore;
        require(amountOut >= amountOutMin, "Router: INSUFFICIENT_OUT");
    }

    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts) {
        require(path.length >= 2, "Router: INVALID_PATH");
        amounts = new uint256[](path.length);
        amounts[0] = amountIn;
        for (uint256 i = 0; i < path.length - 1; i++) {
            address pair = MockPancakeFactory(factory).getPair(path[i], path[i + 1]);
            require(pair != address(0), "Router: NO_PAIR");
            (uint112 r0, uint112 r1, ) = MockPancakePair(pair).getReserves();
            (uint256 rIn, uint256 rOut) = path[i] == MockPancakePair(pair).token0()
                ? (uint256(r0), uint256(r1))
                : (uint256(r1), uint256(r0));
            amounts[i + 1] = getAmountOut(amounts[i], rIn, rOut);
        }
    }

    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        uint256 amountInWithFee = amountIn * 9975;
        return (amountInWithFee * reserveOut) / (reserveIn * 10000 + amountInWithFee);
    }

    function _swapHop(address pair, address input, address to) internal {
        MockPancakePair p = MockPancakePair(pair);
        address t0 = p.token0();
        (uint112 r0, uint112 r1, ) = p.getReserves();
        (uint256 rIn, uint256 rOut) = input == t0 ? (uint256(r0), uint256(r1)) : (uint256(r1), uint256(r0));

        uint256 amountInput = IERC20(input).balanceOf(pair) - rIn;
        uint256 amountOut = getAmountOut(amountInput, rIn, rOut);
        (uint256 out0, uint256 out1) = input == t0 ? (uint256(0), amountOut) : (amountOut, uint256(0));
        p.swap(out0, out1, to);
    }
}
