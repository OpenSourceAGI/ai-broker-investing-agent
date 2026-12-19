// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ITrustAllocator {
    function BPS_DENOMINATOR() external view returns (uint256);
    function cashBps(address user) external view returns (uint256);
    function managerBps(address user, address manager) external view returns (uint256);
    function managersOf(address user) external view returns (address[] memory);
    function allocationSum(address user) external view returns (uint256);
    function setAllocation(address[] calldata managers, uint256[] calldata bps) external;
}
