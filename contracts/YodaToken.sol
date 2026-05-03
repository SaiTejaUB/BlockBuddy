// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// openzeppelin already has erc20, so no need to write that whole thing
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// local-only yoda token for tests/dev
// sepolia uses the class token instead
contract YodaToken is ERC20 {

    address public owner;

    // mint the starting supply to whoever deployed it
    constructor(uint256 initialSupply) ERC20("Yoda", "YODA") {
        owner = msg.sender;
        // this local token uses normal 18 decimals
        _mint(msg.sender, initialSupply * 10 ** decimals());
    }

    // only deployer can call the token helper funcs
    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    // mint some extra tokens, mostly for tests
    function mint(address to, uint256 amount) public onlyOwner {
        _mint(to, amount * 10 ** decimals());
    }

    // send existing owner tokens to a test user
    function distribute(address to, uint256 amount) public onlyOwner {
        _transfer(msg.sender, to, amount * 10 ** decimals());
    }
}
