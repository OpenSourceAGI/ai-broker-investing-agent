// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IManagerRegistry {
    enum Status {
        None,
        Active,
        Paused,
        Slashed
    }

    function statusOf(address manager) external view returns (Status);
    function isActive(address manager) external view returns (bool);
    function bondOf(address manager) external view returns (uint256);
    function pauseFromGuard(address manager) external;
}
