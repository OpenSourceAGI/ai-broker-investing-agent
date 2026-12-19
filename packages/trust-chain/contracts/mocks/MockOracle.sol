// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IPriceOracle} from "../interfaces/IPriceOracle.sol";

/// @notice Test oracle. Production would use Chainlink + TWAP; this MVP does not.
contract MockOracle is IPriceOracle {
    address public immutable owner;
    mapping(address => uint256) private _price;
    mapping(address => bool) private _priced;

    error NotOwner();
    error ZeroAddress();
    error UnknownPrice(address token);

    constructor(address owner_) {
        if (owner_ == address(0)) revert ZeroAddress();
        owner = owner_;
    }

    function setPrice(address token, uint256 price_) external {
        if (msg.sender != owner) revert NotOwner();
        if (token == address(0)) revert ZeroAddress();
        _price[token] = price_;
        _priced[token] = true;
    }

    function price(address token) external view returns (uint256) {
        if (!_priced[token]) revert UnknownPrice(token);
        return _price[token];
    }
}
