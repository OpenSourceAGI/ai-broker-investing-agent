// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title RiskGuard
/// @notice Protocol risk limits for TRUSTCHAIN MVP. These numbers are the
///         product: a test that fails against a limit means the change is
///         wrong. Do not loosen a cap, widen slippage, or delay the drawdown
///         breaker to make a suite pass.
///
/// Comparisons (pinned by tests):
/// - position: allowed when `positionBps <= MAX_POSITION_BPS` (2_000). 2_001 reverts.
/// - slippage: allowed when `slippageBps <= MAX_SLIPPAGE_BPS` (50). 51 reverts.
/// - drawdown: trips when `drawdownBps >= MAX_DRAWDOWN_BPS` (2_000). 1_999 does not.
/// - leverage: allowed when `leverageBps <= MAX_LEVERAGE_BPS` (10_000, spot 1x).
contract RiskGuard {
    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant MAX_POSITION_BPS = 2_000;
    uint256 public constant MAX_SLIPPAGE_BPS = 50;
    uint256 public constant MAX_DRAWDOWN_BPS = 2_000;
    uint256 public constant MAX_LEVERAGE_BPS = 10_000;

    address public immutable owner;
    mapping(address => bool) public allowedAsset;

    error NotOwner();
    error AssetNotAllowed(address token);
    error PositionTooLarge(uint256 positionBps, uint256 maxBps);
    error SlippageTooHigh(uint256 slippageBps, uint256 maxBps);
    error LeverageTooHigh(uint256 leverageBps, uint256 maxBps);
    error ZeroAddress();

    event AssetAllowed(address indexed token, bool allowed);

    constructor(address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        owner = owner_;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function setAllowedAsset(address token, bool allowed) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        allowedAsset[token] = allowed;
        emit AssetAllowed(token, allowed);
    }

    function requireAllowed(address token) public view {
        if (!allowedAsset[token]) revert AssetNotAllowed(token);
    }

    function requireSpotTokens(address tokenIn, address tokenOut) external view {
        requireAllowed(tokenIn);
        requireAllowed(tokenOut);
    }

    /// @dev `positionBps` is the post-trade marked value of `token` as a share
    ///      of sleeve NAV. Equality with the cap is allowed.
    function requirePosition(uint256 positionBps) external pure {
        if (positionBps > MAX_POSITION_BPS) {
            revert PositionTooLarge(positionBps, MAX_POSITION_BPS);
        }
    }

    /// @dev Equality with the cap is allowed. The intent's own `maxSlippageBps`
    ///      cannot exceed the protocol cap.
    function requireSlippage(uint256 slippageBps, uint256 intentMaxSlippageBps) external pure {
        if (intentMaxSlippageBps > MAX_SLIPPAGE_BPS) {
            revert SlippageTooHigh(intentMaxSlippageBps, MAX_SLIPPAGE_BPS);
        }
        uint256 cap = intentMaxSlippageBps;
        if (slippageBps > cap) {
            revert SlippageTooHigh(slippageBps, cap);
        }
    }

    function requireLeverage(uint256 leverageBps) external pure {
        uint256 lev = leverageBps == 0 ? MAX_LEVERAGE_BPS : leverageBps;
        if (lev > MAX_LEVERAGE_BPS) {
            revert LeverageTooHigh(lev, MAX_LEVERAGE_BPS);
        }
    }

    function drawdownBps(uint256 highWaterNav, uint256 currentNav) public pure returns (uint256) {
        if (highWaterNav == 0 || currentNav >= highWaterNav) return 0;
        return ((highWaterNav - currentNav) * BPS_DENOMINATOR) / highWaterNav;
    }

    /// @return tripped true when drawdown is greater than or equal to the cap.
    function drawdownTripped(uint256 highWaterNav, uint256 currentNav) external pure returns (bool) {
        return drawdownBps(highWaterNav, currentNav) >= MAX_DRAWDOWN_BPS;
    }
}
