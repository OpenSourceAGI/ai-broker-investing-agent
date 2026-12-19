// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Guarded spot venue used by the MVP router. Not a live DEX adapter.
interface ISpotVenue {
    function swapExactIn(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address recipient
    ) external returns (uint256 amountOut);
}
