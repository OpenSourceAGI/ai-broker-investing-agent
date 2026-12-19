// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IManagerRegistry} from "./interfaces/IManagerRegistry.sol";
import {ITrustAllocator} from "./interfaces/ITrustAllocator.sol";

/// @title TrustAllocator
/// @notice Per-user trust in basis points. Manager weights may sum to at most
///         10_000; any remainder is cash. After a successful write,
///         manager bps + cash bps always equals 10_000.
contract TrustAllocator is ITrustAllocator {
    uint256 public constant BPS_DENOMINATOR = 10_000;

    IManagerRegistry public immutable registry;
    address public vault;

    mapping(address => address[]) private _managers;
    mapping(address => mapping(address => uint256)) private _bps;
    mapping(address => uint256) private _cashBps;
    mapping(address => bool) private _initialized;

    error ZeroAddress();
    error LengthMismatch();
    error DuplicateManager(address manager);
    error ManagerNotActive(address manager);
    error AllocationOverflow(uint256 managerSum, uint256 maxBps);
    error NotVaultOrSelf();
    error CashAddress();

    event AllocationSet(address indexed user, uint256 cashBps, uint256 managerSum);

    constructor(IManagerRegistry registry_) {
        if (address(registry_) == address(0)) revert ZeroAddress();
        registry = registry_;
        // Unallocated users sit entirely in cash.
    }

    function setVault(address vault_) external {
        if (vault != address(0)) revert NotVaultOrSelf();
        if (vault_ == address(0)) revert ZeroAddress();
        vault = vault_;
    }

    function setAllocation(address[] calldata managers, uint256[] calldata bps) external {
        _setAllocation(msg.sender, managers, bps);
    }

    /// @notice Vault-mediated write so a deposit+allocate flow can stay in one tx.
    function setAllocationFor(
        address user,
        address[] calldata managers,
        uint256[] calldata bps
    ) external {
        if (msg.sender != vault) revert NotVaultOrSelf();
        _setAllocation(user, managers, bps);
    }

    function cashBps(address user) public view returns (uint256) {
        if (!_initialized[user]) return BPS_DENOMINATOR;
        return _cashBps[user];
    }

    function managerBps(address user, address manager) external view returns (uint256) {
        return _bps[user][manager];
    }

    function managersOf(address user) external view returns (address[] memory) {
        return _managers[user];
    }

    function allocationSum(address user) public view returns (uint256) {
        uint256 sum = cashBps(user);
        address[] storage list = _managers[user];
        for (uint256 i = 0; i < list.length; i++) {
            sum += _bps[user][list[i]];
        }
        return sum;
    }

    function _setAllocation(
        address user,
        address[] calldata managers,
        uint256[] calldata bps
    ) internal {
        if (managers.length != bps.length) revert LengthMismatch();

        _clear(user);

        uint256 managerSum = 0;
        for (uint256 i = 0; i < managers.length; i++) {
            address manager = managers[i];
            uint256 weight = bps[i];
            if (manager == address(0)) revert CashAddress();
            if (_bps[user][manager] != 0) revert DuplicateManager(manager);
            if (weight == 0) continue;
            if (!registry.isActive(manager)) revert ManagerNotActive(manager);
            managerSum += weight;
            // Check after each add so an overflow cannot wrap past 10_000.
            if (managerSum > BPS_DENOMINATOR) {
                revert AllocationOverflow(managerSum, BPS_DENOMINATOR);
            }
            _bps[user][manager] = weight;
            _managers[user].push(manager);
        }

        uint256 cash = BPS_DENOMINATOR - managerSum;
        _cashBps[user] = cash;
        _initialized[user] = true;

        if (allocationSum(user) != BPS_DENOMINATOR) {
            revert AllocationOverflow(allocationSum(user), BPS_DENOMINATOR);
        }

        emit AllocationSet(user, cash, managerSum);
    }

    function _clear(address user) internal {
        address[] storage list = _managers[user];
        for (uint256 i = 0; i < list.length; i++) {
            delete _bps[user][list[i]];
        }
        delete _managers[user];
        _cashBps[user] = 0;
    }
}
