// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IManagerRegistry} from "./interfaces/IManagerRegistry.sol";

/// @title ManagerRegistry
/// @notice Managers post a TRUST bond. Status is active, paused, or slashed.
///         The minimum bond is exact: `MIN_BOND` succeeds, `MIN_BOND - 1` fails.
contract ManagerRegistry is IManagerRegistry {
    using SafeERC20 for IERC20;

    /// @dev 1_000 TRUST. Tests pin this number; do not lower it to make a fixture cheaper.
    uint256 public constant MIN_BOND = 1_000 ether;

    IERC20 public immutable trust;
    address public immutable owner;
    address public treasury;
    address public guard;

    mapping(address => Status) private _status;
    mapping(address => uint256) private _bond;

    error NotOwner();
    error NotGuard();
    error ZeroAddress();
    error BondTooSmall(uint256 provided, uint256 minimum);
    error AlreadyRegistered();
    error UnknownManager();
    error ManagerSlashed();
    error InvalidStatus();

    event ManagerRegistered(address indexed manager, uint256 bond);
    event ManagerPaused(address indexed manager);
    event ManagerUnpaused(address indexed manager);
    event ManagerSlashedEvent(address indexed manager, uint256 bond);
    event GuardUpdated(address indexed guard);
    event TreasuryUpdated(address indexed treasury);

    constructor(IERC20 trust_, address owner_, address treasury_) {
        if (address(trust_) == address(0) || owner_ == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        trust = trust_;
        owner = owner_;
        treasury = treasury_;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function setGuard(address guard_) external onlyOwner {
        if (guard_ == address(0)) revert ZeroAddress();
        guard = guard_;
        emit GuardUpdated(guard_);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
    }

    function register() external {
        if (_status[msg.sender] != Status.None) revert AlreadyRegistered();
        trust.safeTransferFrom(msg.sender, address(this), MIN_BOND);
        _bond[msg.sender] = MIN_BOND;
        _status[msg.sender] = Status.Active;
        emit ManagerRegistered(msg.sender, MIN_BOND);
    }

    /// @notice Register with an explicit bond. The bond must be at least MIN_BOND.
    function registerWithBond(uint256 bond) external {
        if (_status[msg.sender] != Status.None) revert AlreadyRegistered();
        if (bond < MIN_BOND) revert BondTooSmall(bond, MIN_BOND);
        trust.safeTransferFrom(msg.sender, address(this), bond);
        _bond[msg.sender] = bond;
        _status[msg.sender] = Status.Active;
        emit ManagerRegistered(msg.sender, bond);
    }

    function pauseManager(address manager) external onlyOwner {
        _pause(manager);
    }

    function pauseFromGuard(address manager) external {
        if (msg.sender != guard) revert NotGuard();
        _pause(manager);
    }

    function unpauseManager(address manager) external onlyOwner {
        Status current = _status[manager];
        if (current == Status.None) revert UnknownManager();
        if (current == Status.Slashed) revert ManagerSlashed();
        if (current != Status.Paused) revert InvalidStatus();
        _status[manager] = Status.Active;
        emit ManagerUnpaused(manager);
    }

    function slash(address manager) external onlyOwner {
        Status current = _status[manager];
        if (current == Status.None) revert UnknownManager();
        if (current == Status.Slashed) revert ManagerSlashed();
        uint256 bond = _bond[manager];
        _bond[manager] = 0;
        _status[manager] = Status.Slashed;
        if (bond > 0) {
            trust.safeTransfer(treasury, bond);
        }
        emit ManagerSlashedEvent(manager, bond);
    }

    function statusOf(address manager) external view returns (Status) {
        return _status[manager];
    }

    function isActive(address manager) external view returns (bool) {
        return _status[manager] == Status.Active;
    }

    function bondOf(address manager) external view returns (uint256) {
        return _bond[manager];
    }

    function _pause(address manager) internal {
        Status current = _status[manager];
        if (current == Status.None) revert UnknownManager();
        if (current == Status.Slashed) revert ManagerSlashed();
        if (current != Status.Active) revert InvalidStatus();
        _status[manager] = Status.Paused;
        emit ManagerPaused(manager);
    }
}
