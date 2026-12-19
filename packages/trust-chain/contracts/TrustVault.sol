// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IManagerRegistry} from "./interfaces/IManagerRegistry.sol";
import {ITrustAllocator} from "./interfaces/ITrustAllocator.sol";
import {IPriceOracle} from "./interfaces/IPriceOracle.sol";
import {ISpotVenue} from "./interfaces/ISpotVenue.sol";
import {RiskGuard} from "./RiskGuard.sol";
import {TrustAllocator} from "./TrustAllocator.sol";

/// @title TrustVault
/// @notice ERC-4626-style share vault with isolated manager sleeves.
///         Share price is per depositor: a global share price would socialize
///         sleeve losses, which the protocol forbids. `totalAssets()` is marked
///         TVL. Settlement uses `assetsOf(account)`.
contract TrustVault is ERC20, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    uint256 public constant BPS_DENOMINATOR = 10_000;

    IERC20 public immutable assetToken;
    TrustAllocator public immutable allocator;
    IManagerRegistry public immutable registry;
    RiskGuard public immutable riskGuard;
    IPriceOracle public immutable oracle;
    address public immutable owner;

    ISpotVenue public venue;
    address public router;

    mapping(address => uint256) public idleCash;
    mapping(address => mapping(address => uint256)) public sleeveShares;
    mapping(address => uint256) public sleeveShareSupply;
    mapping(address => uint256) public sleeveCash;
    mapping(address => mapping(address => uint256)) public sleeveToken;
    mapping(address => address[]) private _sleeveTokens;
    mapping(address => mapping(address => bool)) private _sleeveHasToken;
    mapping(address => uint256) public sleeveHighWater;
    mapping(address => address[]) private _appliedManagers;
    address[] private _vaultTokens;
    mapping(address => bool) private _vaultHasToken;

    error ZeroAddress();
    error ZeroAmount();
    error NotOwner();
    error NotRouter();
    error InsufficientShares();
    error InsufficientLiquidity();
    error InactiveManager();
    error SameToken();
    error ZeroSleeve();

    event Deposit(address indexed caller, address indexed owner, uint256 assets, uint256 shares);
    event Withdraw(
        address indexed caller,
        address indexed receiver,
        address indexed owner,
        uint256 assets,
        uint256 shares
    );
    event AllocationSynced(address indexed user);
    event SleeveSwap(
        address indexed manager,
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 amountIn,
        uint256 amountOut
    );
    event DrawdownTripped(address indexed manager, uint256 highWater, uint256 nav, uint256 drawdownBps);

    constructor(
        IERC20 asset_,
        TrustAllocator allocator_,
        IManagerRegistry registry_,
        RiskGuard riskGuard_,
        IPriceOracle oracle_,
        address owner_
    ) ERC20("TRUSTCHAIN Vault Share", "tvTRUST") {
        if (
            address(asset_) == address(0) ||
            address(allocator_) == address(0) ||
            address(registry_) == address(0) ||
            address(riskGuard_) == address(0) ||
            address(oracle_) == address(0) ||
            owner_ == address(0)
        ) revert ZeroAddress();
        assetToken = asset_;
        allocator = allocator_;
        registry = registry_;
        riskGuard = riskGuard_;
        oracle = oracle_;
        owner = owner_;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyRouter() {
        if (msg.sender != router) revert NotRouter();
        _;
    }

    function setRouter(address router_) external onlyOwner {
        if (router_ == address(0)) revert ZeroAddress();
        router = router_;
    }

    function setVenue(ISpotVenue venue_) external onlyOwner {
        if (address(venue_) == address(0)) revert ZeroAddress();
        venue = venue_;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function asset() external view returns (address) {
        return address(assetToken);
    }

    function totalAssets() public view returns (uint256) {
        uint256 nav = _markedBalance(address(assetToken), assetToken.balanceOf(address(this)));
        for (uint256 i = 0; i < _vaultTokens.length; i++) {
            address token = _vaultTokens[i];
            nav += _markedBalance(token, IERC20(token).balanceOf(address(this)));
        }
        return nav;
    }

    function assetsOf(address user) public view returns (uint256) {
        uint256 nav = idleCash[user];
        address[] storage managers = _appliedManagers[user];
        for (uint256 i = 0; i < managers.length; i++) {
            nav += sleeveClaim(user, managers[i]);
        }
        return nav;
    }

    function sleeveNav(address manager) public view returns (uint256) {
        uint256 nav = sleeveCash[manager];
        address[] storage tokens = _sleeveTokens[manager];
        for (uint256 i = 0; i < tokens.length; i++) {
            address token = tokens[i];
            nav += _markedBalance(token, sleeveToken[manager][token]);
        }
        return nav;
    }

    function sleeveClaim(address user, address manager) public view returns (uint256) {
        uint256 shares = sleeveShares[user][manager];
        uint256 supply = sleeveShareSupply[manager];
        if (shares == 0 || supply == 0) return 0;
        return (shares * sleeveNav(manager)) / supply;
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        uint256 supply = totalSupply();
        uint256 tvl = _sumIdleAndSleeves();
        if (supply == 0 || tvl == 0) return assets;
        return (assets * supply) / tvl;
    }

    function convertToAssets(uint256 shares) public view returns (uint256) {
        uint256 supply = totalSupply();
        uint256 tvl = _sumIdleAndSleeves();
        if (supply == 0) return shares;
        return (shares * tvl) / supply;
    }

    function previewDeposit(uint256 assets) external view returns (uint256) {
        return convertToShares(assets);
    }

    function previewRedeem(uint256 shares) external view returns (uint256) {
        return convertToAssets(shares);
    }

    function deposit(uint256 assets, address receiver) external nonReentrant whenNotPaused returns (uint256 shares) {
        if (assets == 0) revert ZeroAmount();
        if (receiver == address(0)) revert ZeroAddress();

        uint256 navBefore = assetsOf(receiver);
        uint256 shareBal = balanceOf(receiver);
        shares = (shareBal == 0 || navBefore == 0) ? assets : (assets * shareBal) / navBefore;
        if (shares == 0) revert ZeroAmount();

        assetToken.safeTransferFrom(msg.sender, address(this), assets);
        idleCash[receiver] += assets;
        _mint(receiver, shares);
        emit Deposit(msg.sender, receiver, assets, shares);
    }

    function redeem(uint256 shares, address receiver, address shareOwner)
        external
        nonReentrant
        returns (uint256 assets)
    {
        if (shares == 0) revert ZeroAmount();
        if (receiver == address(0) || shareOwner == address(0)) revert ZeroAddress();
        if (msg.sender != shareOwner) revert NotOwner();
        uint256 shareBal = balanceOf(shareOwner);
        if (shares > shareBal) revert InsufficientShares();

        uint256 nav = assetsOf(shareOwner);
        assets = (shares * nav) / shareBal;
        if (assets == 0) revert ZeroAmount();

        _burn(shareOwner, shares);
        _pullLiquid(shareOwner, assets);
        assetToken.safeTransfer(receiver, assets);
        emit Withdraw(msg.sender, receiver, shareOwner, assets, shares);
    }

    function withdraw(uint256 assets, address receiver, address shareOwner)
        external
        nonReentrant
        returns (uint256 shares)
    {
        if (assets == 0) revert ZeroAmount();
        if (receiver == address(0) || shareOwner == address(0)) revert ZeroAddress();
        if (msg.sender != shareOwner) revert NotOwner();
        uint256 nav = assetsOf(shareOwner);
        uint256 shareBal = balanceOf(shareOwner);
        if (nav == 0 || shareBal == 0) revert InsufficientShares();
        shares = (assets * shareBal + nav - 1) / nav; // round up shares burned
        if (shares > shareBal) revert InsufficientShares();

        _burn(shareOwner, shares);
        _pullLiquid(shareOwner, assets);
        assetToken.safeTransfer(receiver, assets);
        emit Withdraw(msg.sender, receiver, shareOwner, assets, shares);
    }

    function setAllocation(address[] calldata managers, uint256[] calldata bps) external nonReentrant {
        allocator.setAllocationFor(msg.sender, managers, bps);
        _sync(msg.sender);
    }

    function syncAllocation(address user) external nonReentrant {
        _sync(user);
    }

    /// @notice Router entry: scale a spot intent by sleeve percent and enforce RiskGuard.
    function executeSleeveSwap(
        address manager,
        address tokenIn,
        address tokenOut,
        uint16 sleevePercentBps,
        uint16 maxSlippageBps,
        uint16 leverageBps
    ) external onlyRouter nonReentrant whenNotPaused returns (uint256 amountOut) {
        if (!registry.isActive(manager)) revert InactiveManager();
        if (tokenIn == tokenOut) revert SameToken();
        if (sleevePercentBps == 0 || sleevePercentBps > BPS_DENOMINATOR) revert ZeroAmount();

        riskGuard.requireSpotTokens(tokenIn, tokenOut);
        riskGuard.requireLeverage(leverageBps);

        _enforceDrawdown(manager);

        uint256 balIn = _sleeveBalance(manager, tokenIn);
        uint256 amountIn = (balIn * uint256(sleevePercentBps)) / BPS_DENOMINATOR;
        if (amountIn == 0) revert ZeroAmount();

        uint256 expectedOut = (amountIn * oracle.price(tokenIn)) / oracle.price(tokenOut);

        assetApprove(tokenIn, address(venue), amountIn);
        // minAmountOut is 0 so RiskGuard, not the venue, is the slippage authority.
        amountOut = venue.swapExactIn(tokenIn, tokenOut, amountIn, 0, address(this));

        uint256 slippageBps = 0;
        if (amountOut < expectedOut) {
            slippageBps = ((expectedOut - amountOut) * BPS_DENOMINATOR) / expectedOut;
        }
        riskGuard.requireSlippage(slippageBps, maxSlippageBps);

        _debitSleeve(manager, tokenIn, amountIn);
        _creditSleeve(manager, tokenOut, amountOut);

        _checkPositionAndDrawdown(manager, tokenOut);
        emit SleeveSwap(manager, tokenIn, tokenOut, amountIn, amountOut);
    }

    function _checkPositionAndDrawdown(address manager, address tokenOut) internal {
        uint256 nav = sleeveNav(manager);
        if (nav == 0) revert ZeroSleeve();
        if (tokenOut != address(assetToken)) {
            uint256 positionValue = _markedBalance(tokenOut, sleeveToken[manager][tokenOut]);
            riskGuard.requirePosition((positionValue * BPS_DENOMINATOR) / nav);
        }
        _updateHighWaterAndTrip(manager, nav);
    }

    /// @notice Mark sleeve NAV and trip the drawdown breaker if needed.
    function refreshSleeve(address manager) external {
        uint256 nav = sleeveNav(manager);
        _updateHighWaterAndTrip(manager, nav);
    }

    function assetApprove(address token, address spender, uint256 amount) internal {
        IERC20(token).forceApprove(spender, amount);
    }

    function _sync(address user) internal {
        uint256 nav = assetsOf(user);
        address[] memory previous = _appliedManagers[user];

        // Pull every sleeve claim back to idle cash, then redeploy to targets.
        // Rebalance requires sleeve cash; MVP tests allocate before trading.
        for (uint256 i = 0; i < previous.length; i++) {
            uint256 claim = sleeveClaim(user, previous[i]);
            if (claim > 0) {
                _withdrawSleeveToIdle(user, previous[i], claim);
            }
        }
        delete _appliedManagers[user];

        if (nav == 0) {
            emit AllocationSynced(user);
            return;
        }

        address[] memory managers = allocator.managersOf(user);
        for (uint256 i = 0; i < managers.length; i++) {
            address manager = managers[i];
            if (!registry.isActive(manager)) revert InactiveManager();
            uint256 target = (nav * allocator.managerBps(user, manager)) / BPS_DENOMINATOR;
            if (target == 0) continue;
            _depositIdleToSleeve(user, manager, target);
            _appliedManagers[user].push(manager);
        }

        // Cash remainder and rounding dust stay in idleCash[user].

        emit AllocationSynced(user);
    }

    function _depositIdleToSleeve(address user, address manager, uint256 assets) internal {
        if (idleCash[user] < assets) revert InsufficientLiquidity();
        idleCash[user] -= assets;

        uint256 nav = sleeveNav(manager);
        uint256 supply = sleeveShareSupply[manager];
        uint256 minted = (supply == 0 || nav == 0) ? assets : (assets * supply) / nav;
        if (minted == 0) revert ZeroAmount();

        sleeveCash[manager] += assets;
        sleeveShares[user][manager] += minted;
        sleeveShareSupply[manager] = supply + minted;

        if (sleeveHighWater[manager] == 0) {
            sleeveHighWater[manager] = sleeveNav(manager);
        }
    }

    function _withdrawSleeveToIdle(address user, address manager, uint256 assets) internal {
        uint256 claim = sleeveClaim(user, manager);
        if (assets > claim) assets = claim;
        if (assets == 0) return;
        if (sleeveCash[manager] < assets) revert InsufficientLiquidity();

        uint256 supply = sleeveShareSupply[manager];
        uint256 nav = sleeveNav(manager);
        uint256 sharesToBurn = (assets * supply + nav - 1) / nav;
        if (sharesToBurn > sleeveShares[user][manager]) {
            sharesToBurn = sleeveShares[user][manager];
        }

        sleeveShares[user][manager] -= sharesToBurn;
        sleeveShareSupply[manager] = supply - sharesToBurn;
        sleeveCash[manager] -= assets;
        idleCash[user] += assets;
    }

    function _pullLiquid(address user, uint256 assets) internal {
        if (idleCash[user] < assets) {
            address[] storage managers = _appliedManagers[user];
            for (uint256 i = 0; i < managers.length && idleCash[user] < assets; i++) {
                uint256 claim = sleeveClaim(user, managers[i]);
                if (claim == 0) continue;
                uint256 need = assets - idleCash[user];
                uint256 take = need < claim ? need : claim;
                _withdrawSleeveToIdle(user, managers[i], take);
            }
        }
        if (idleCash[user] < assets) revert InsufficientLiquidity();
        idleCash[user] -= assets;
    }

    function _sleeveBalance(address manager, address token) internal view returns (uint256) {
        if (token == address(assetToken)) return sleeveCash[manager];
        return sleeveToken[manager][token];
    }

    function _debitSleeve(address manager, address token, uint256 amount) internal {
        if (token == address(assetToken)) {
            sleeveCash[manager] -= amount;
        } else {
            sleeveToken[manager][token] -= amount;
        }
    }

    function _creditSleeve(address manager, address token, uint256 amount) internal {
        if (token == address(assetToken)) {
            sleeveCash[manager] += amount;
        } else {
            if (!_sleeveHasToken[manager][token]) {
                _sleeveHasToken[manager][token] = true;
                _sleeveTokens[manager].push(token);
            }
            if (!_vaultHasToken[token]) {
                _vaultHasToken[token] = true;
                _vaultTokens.push(token);
            }
            sleeveToken[manager][token] += amount;
        }
    }

    function _markedBalance(address token, uint256 amount) internal view returns (uint256) {
        if (amount == 0) return 0;
        return (amount * oracle.price(token)) / 1e18;
    }

    function _sumIdleAndSleeves() internal view returns (uint256) {
        return totalAssets();
    }

    function _enforceDrawdown(address manager) internal {
        uint256 nav = sleeveNav(manager);
        uint256 hwm = sleeveHighWater[manager];
        if (riskGuard.drawdownTripped(hwm, nav)) {
            registry.pauseFromGuard(manager);
            emit DrawdownTripped(manager, hwm, nav, riskGuard.drawdownBps(hwm, nav));
            revert InactiveManager();
        }
    }

    function _updateHighWaterAndTrip(address manager, uint256 nav) internal {
        uint256 hwm = sleeveHighWater[manager];
        if (nav > hwm) {
            sleeveHighWater[manager] = nav;
            return;
        }
        if (riskGuard.drawdownTripped(hwm, nav)) {
            if (registry.isActive(manager)) {
                registry.pauseFromGuard(manager);
            }
            emit DrawdownTripped(manager, hwm, nav, riskGuard.drawdownBps(hwm, nav));
        }
    }
}
