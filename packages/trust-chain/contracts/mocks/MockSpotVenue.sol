// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPriceOracle} from "../interfaces/IPriceOracle.sol";
import {ISpotVenue} from "../interfaces/ISpotVenue.sol";

/// @notice Inventory spot venue for tests. `extraSlippageBps` reduces output so
///         slippage-cap tests can pin the boundary without a live DEX.
contract MockSpotVenue is ISpotVenue {
    using SafeERC20 for IERC20;

    uint256 public constant BPS_DENOMINATOR = 10_000;

    address public immutable owner;
    IPriceOracle public immutable oracle;
    uint256 public extraSlippageBps;

    error NotOwner();
    error ZeroAddress();
    error InsufficientOutput(uint256 amountOut, uint256 minAmountOut);

    constructor(address owner_, IPriceOracle oracle_) {
        if (owner_ == address(0) || address(oracle_) == address(0)) revert ZeroAddress();
        owner = owner_;
        oracle = oracle_;
    }

    function setExtraSlippageBps(uint256 bps) external {
        if (msg.sender != owner) revert NotOwner();
        extraSlippageBps = bps;
    }

    function quote(address tokenIn, address tokenOut, uint256 amountIn) public view returns (uint256) {
        uint256 pxIn = oracle.price(tokenIn);
        uint256 pxOut = oracle.price(tokenOut);
        return (amountIn * pxIn) / pxOut;
    }

    function swapExactIn(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address recipient
    ) external returns (uint256 amountOut) {
        IERC20(tokenIn).safeTransferFrom(msg.sender, address(this), amountIn);
        uint256 fair = quote(tokenIn, tokenOut, amountIn);
        amountOut = (fair * (BPS_DENOMINATOR - extraSlippageBps)) / BPS_DENOMINATOR;
        if (amountOut < minAmountOut) revert InsufficientOutput(amountOut, minAmountOut);
        IERC20(tokenOut).safeTransfer(recipient, amountOut);
    }
}
