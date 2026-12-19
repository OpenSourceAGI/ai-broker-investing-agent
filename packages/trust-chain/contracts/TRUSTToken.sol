// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/Nonces.sol";

contract TRUSTToken is ERC20, ERC20Permit, ERC20Votes, Ownable, Pausable {
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 10**18;
    uint256 public constant ECOSYSTEM_PERCENT = 30;
    uint256 public constant TREASURY_PERCENT = 20;
    uint256 public constant TEAM_PERCENT = 10;
    uint256 public constant EMISSION_PERCENT = 40;
    uint256 public constant EMISSION_CAP = (MAX_SUPPLY * EMISSION_PERCENT) / 100;
    uint256 public emissionMinted;
    address public ecosystemPool;
    address public treasuryPool;
    address public teamVesting;
    mapping(address => bool) public authorizedMinters;

    event MinterAdded(address indexed minter);
    event MinterRemoved(address indexed minter);
    event PoolAddressUpdated(string poolName, address newAddress);
    event ManagerRewardMinted(address indexed manager, uint256 amount);

    constructor(
        address _ecosystemPool,
        address _treasuryPool,
        address _teamVesting
    )
        ERC20("TRUSTCHAIN", "TRUST")
        ERC20Permit("TRUSTCHAIN")
        Ownable(msg.sender)
    {
        require(_ecosystemPool != address(0), "Invalid ecosystem pool address");
        require(_treasuryPool != address(0), "Invalid treasury pool address");
        require(_teamVesting != address(0), "Invalid team vesting address");

        ecosystemPool = _ecosystemPool;
        treasuryPool = _treasuryPool;
        teamVesting = _teamVesting;

        _mint(_ecosystemPool, (MAX_SUPPLY * ECOSYSTEM_PERCENT) / 100);
        _mint(_treasuryPool, (MAX_SUPPLY * TREASURY_PERCENT) / 100);
        _mint(_teamVesting, (MAX_SUPPLY * TEAM_PERCENT) / 100);
    }

    function addMinter(address minter) external onlyOwner {
        require(minter != address(0), "Invalid minter address");
        authorizedMinters[minter] = true;
        emit MinterAdded(minter);
    }

    function removeMinter(address minter) external onlyOwner {
        authorizedMinters[minter] = false;
        emit MinterRemoved(minter);
    }

    function mintManagerReward(address manager, uint256 amount) external whenNotPaused {
        require(authorizedMinters[msg.sender], "Not authorized to mint");
        require(manager != address(0), "Invalid manager address");
        require(emissionMinted + amount <= EMISSION_CAP, "Exceeds emission cap");
        require(totalSupply() + amount <= MAX_SUPPLY, "Exceeds max supply");

        emissionMinted += amount;
        _mint(manager, amount);
        emit ManagerRewardMinted(manager, amount);
    }

    function updateEcosystemPool(address _newPool) external onlyOwner {
        require(_newPool != address(0), "Invalid address");
        ecosystemPool = _newPool;
        emit PoolAddressUpdated("ecosystem", _newPool);
    }

    function updateTreasuryPool(address _newPool) external onlyOwner {
        require(_newPool != address(0), "Invalid address");
        treasuryPool = _newPool;
        emit PoolAddressUpdated("treasury", _newPool);
    }

    function updateTeamVesting(address _newVesting) external onlyOwner {
        require(_newVesting != address(0), "Invalid address");
        teamVesting = _newVesting;
        emit PoolAddressUpdated("teamVesting", _newVesting);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function _update(address from, address to, uint256 value)
        internal virtual override(ERC20, ERC20Votes) whenNotPaused
    {
        super._update(from, to, value);
    }

    function nonces(address owner)
        public view virtual override(ERC20Permit, Nonces)
        returns (uint256)
    {
        return super.nonces(owner);
    }
}
