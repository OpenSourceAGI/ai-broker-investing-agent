// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IManagerRegistry} from "./interfaces/IManagerRegistry.sol";
import {RiskGuard} from "./RiskGuard.sol";
import {TrustVault} from "./TrustVault.sol";

/// @title OrderRouter
/// @notice Guarded MVP stub. Managers submit spot intents as a percent of
///         their sleeve; the vault scales and executes. Live Uniswap / 1inch /
///         Curve adapters, batching, and private relays are out of scope.
contract OrderRouter {
    IManagerRegistry public immutable registry;
    RiskGuard public immutable riskGuard;
    TrustVault public immutable vault;

    struct SpotIntent {
        address tokenIn;
        address tokenOut;
        uint16 sleevePercentBps;
        uint16 maxSlippageBps;
        uint16 leverageBps;
    }

    error InactiveManager();
    error ZeroPercent();

    event IntentExecuted(
        address indexed manager,
        address tokenIn,
        address tokenOut,
        uint16 sleevePercentBps,
        uint256 amountOut
    );

    constructor(IManagerRegistry registry_, RiskGuard riskGuard_, TrustVault vault_) {
        registry = registry_;
        riskGuard = riskGuard_;
        vault = vault_;
    }

    function executeSpot(SpotIntent calldata intent) external returns (uint256 amountOut) {
        if (!registry.isActive(msg.sender)) revert InactiveManager();
        if (intent.sleevePercentBps == 0) revert ZeroPercent();

        riskGuard.requireSpotTokens(intent.tokenIn, intent.tokenOut);
        riskGuard.requireLeverage(intent.leverageBps);
        if (intent.maxSlippageBps > riskGuard.MAX_SLIPPAGE_BPS()) {
            riskGuard.requireSlippage(intent.maxSlippageBps, intent.maxSlippageBps);
        }

        amountOut = vault.executeSleeveSwap(
            msg.sender,
            intent.tokenIn,
            intent.tokenOut,
            intent.sleevePercentBps,
            intent.maxSlippageBps,
            intent.leverageBps
        );
        emit IntentExecuted(
            msg.sender,
            intent.tokenIn,
            intent.tokenOut,
            intent.sleevePercentBps,
            amountOut
        );
    }
}
