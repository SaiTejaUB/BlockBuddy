// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// OpenZeppelin has a ready-made ERC20 we can just inherit from
// saves us from writing all the basic token stuff ourselves
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// YODA is the token we use inside BlockBuddy
// people need it to post help requests with rewards and to rent items
// i named it Yoda just for fun, not sure if that was a good idea lol
contract YodaToken is ERC20 {

    address public owner;

    // when you first deploy this, it mints some tokens to whoever deployed it
    // initialSupply is how many tokens to start with (we pass 1,000,000 when deploying)
    constructor(uint256 initialSupply) ERC20("Yoda", "YODA") {
        owner = msg.sender;
        // decimals() returns 18, so this gives us the right number of "wei-like" units
        _mint(msg.sender, initialSupply * 10 ** decimals());
    }

    // only the owner (whoever deployed this) can call these
    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    // lets the owner create more tokens and send them to someone
    // we use this in tests to give test users some tokens to play with
    function mint(address to, uint256 amount) public onlyOwner {
        _mint(to, amount * 10 ** decimals());
    }

    // shortcut to send tokens from the owner wallet to someone
    // same as mint but uses existing supply instead of creating new ones
    function distribute(address to, uint256 amount) public onlyOwner {
        _transfer(msg.sender, to, amount * 10 ** decimals());
    }
}
