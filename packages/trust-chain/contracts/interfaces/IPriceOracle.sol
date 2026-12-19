// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @notice Asset-quoted price with 18 decimals. `price(vaultAsset)` is 1e18.
interface IPriceOracle {
    function price(address token) external view returns (uint256);
}
