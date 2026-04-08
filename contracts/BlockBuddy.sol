// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

// main contract for the app
// handles help requests, item rentals, and ratings between neighbours
contract BlockBuddy {

    IERC20 public yoda; // the token contract, stored so we can call transfer etc
    address public owner;  // whoever deployed this contract

    // a help request posted by a neighbour
    // category is a number: 0=grocery, 1=furniture/moving, 2=repairs, 3=other
    // status: 0=open (nobody took it), 1=taken (someone accepted), 2=done
    struct Request {
        string title;
        string description;
        uint8 category;
        uint256 reward;  // in YODA tokens, can be 0 if they don't want to offer anything
        address poster;
        address helper;  // whoever accepted the request
        uint8 status;
    }

    // an item someone is renting out
    struct Item {
        string name;
        string description;
        uint256 pricePerDay;
        uint256 deposit;      // returned when item comes back
        address owner;
        address renter;       // whoever currently has it, empty if nobody
        uint256 rentedUntil;  // timestamp of when the rental ends
        bool isRented;
    }

    // tracks someone's total score and how many times they've been rated
    // average = totalScore / count
    struct Rating {
        uint256 totalScore;
        uint256 count;
    }

    // these are basically our "databases" - arrays of each thing
    Request[] public requests;
    Item[] public items;

    // maps a wallet address to their rating info
    mapping(address => Rating) public ratings;

    // tracks who has already rated who, so people can't rate the same person twice
    // it's like: hasRated[rater][person being rated] = true/false
    mapping(address => mapping(address => bool)) public hasRated;

    // events get stored in the blockchain's transaction logs
    // cheaper than storing data in the contract, good for stuff like comments
    event RequestPosted(uint256 indexed id, address indexed poster, string title, uint256 reward);
    event RequestAccepted(uint256 indexed id, address indexed helper);
    event RequestCompleted(uint256 indexed id);
    event ItemListed(uint256 indexed id, address indexed owner, string name);
    event ItemRented(uint256 indexed id, address indexed renter, uint256 numDays);
    event ItemReturned(uint256 indexed id);
    event UserRated(address indexed rated, address indexed rater, uint8 score, string comment);

    // reusable checks - cleaner than putting require() in every function
    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    modifier requestExists(uint256 id) {
        require(id < requests.length, "request does not exist");
        _;
    }

    modifier itemExists(uint256 id) {
        require(id < items.length, "item does not exist");
        _;
    }

    // yodaAddress is the deployed YodaToken contract we want to use
    constructor(address yodaAddress) {
        owner = msg.sender;
        yoda = IERC20(yodaAddress);
    }

    // anyone can post a request, reward is optional (pass 0 if you don't want to offer tokens)
    // if there IS a reward, the user has to approve() the transfer first in the frontend
    // - took me a while to figure that out, you can't just transfer someone else's tokens
    function postRequest(
        string memory title,
        string memory description,
        uint8 category,
        uint256 reward
    ) public {
        require(bytes(title).length > 0, "title required");
        require(category <= 3, "invalid category");

        if (reward > 0) {
            // pulls tokens from the poster's wallet into this contract
            // the poster has to call approve() before this or it reverts
            require(
                yoda.transferFrom(msg.sender, address(this), reward),
                "token transfer failed - did you approve first?"
            );
        }

        requests.push(Request({
            title: title,
            description: description,
            category: category,
            reward: reward,
            poster: msg.sender,
            helper: address(0), // nobody has accepted yet
            status: 0
        }));

        emit RequestPosted(requests.length - 1, msg.sender, title, reward);
    }

    // someone volunteers to help with a request
    function acceptRequest(uint256 id) public requestExists(id) {
        Request storage req = requests[id];
        require(req.status == 0, "request is not open");
        require(req.poster != msg.sender, "cannot accept your own request");

        req.helper = msg.sender;
        req.status = 1;

        emit RequestAccepted(id, msg.sender);
    }

    // the person who posted it marks it as done and the reward goes to the helper
    // only the poster can do this - makes sense, they're the one confirming the work is done
    function completeRequest(uint256 id) public requestExists(id) {
        Request storage req = requests[id];
        require(req.status == 1, "request is not in progress");
        require(req.poster == msg.sender, "only poster can complete");

        req.status = 2;

        if (req.reward > 0) {
            yoda.transfer(req.helper, req.reward);
        }

        emit RequestCompleted(id);
    }

    // returns the details of a request by its index in the array
    function getRequest(uint256 id) public view requestExists(id) returns (
        string memory title,
        string memory description,
        uint8 category,
        uint256 reward,
        address poster,
        uint8 status
    ) {
        Request storage req = requests[id];
        return (req.title, req.description, req.category, req.reward, req.poster, req.status);
    }

    function getRequestCount() public view returns (uint256) {
        return requests.length;
    }

    // list an item for rent - price is per day in YODA tokens
    function listItem(
        string memory name,
        string memory description,
        uint256 pricePerDay,
        uint256 deposit
    ) public {
        require(bytes(name).length > 0, "name required");
        require(pricePerDay > 0, "price must be greater than zero");

        items.push(Item({
            name: name,
            description: description,
            pricePerDay: pricePerDay,
            deposit: deposit,
            owner: msg.sender,
            renter: address(0),
            rentedUntil: 0,
            isRented: false
        }));

        emit ItemListed(items.length - 1, msg.sender, name);
    }

    // renter pays (price * days) + deposit up front
    // the rental fee goes straight to the owner, deposit is held here until return
    function rentItem(uint256 id, uint256 numDays) public itemExists(id) {
        Item storage item = items[id];
        require(!item.isRented, "item is already rented");
        require(item.owner != msg.sender, "cannot rent your own item");
        require(numDays > 0, "must rent for at least 1 day");

        uint256 totalCost = (item.pricePerDay * numDays) + item.deposit;

        // again the renter needs to approve() this amount before calling rentItem
        require(
            yoda.transferFrom(msg.sender, address(this), totalCost),
            "token transfer failed - did you approve first?"
        );

        // owner gets paid right away for the rental days
        // deposit stays in the contract until the item is returned
        yoda.transfer(item.owner, item.pricePerDay * numDays);

        item.renter = msg.sender;
        item.isRented = true;
        item.rentedUntil = block.timestamp + (numDays * 1 days);

        emit ItemRented(id, msg.sender, numDays);
    }

    // renter returns the item and gets their deposit back
    function returnItem(uint256 id) public itemExists(id) {
        Item storage item = items[id];
        require(item.isRented, "item is not rented");
        require(item.renter == msg.sender, "you are not the renter");

        if (item.deposit > 0) {
            yoda.transfer(item.renter, item.deposit);
        }

        // reset the item back to available
        item.renter = address(0);
        item.isRented = false;
        item.rentedUntil = 0;

        emit ItemReturned(id);
    }

    function getItem(uint256 id) public view itemExists(id) returns (
        string memory name,
        string memory description,
        uint256 pricePerDay,
        uint256 deposit,
        address itemOwner,
        bool isRented
    ) {
        Item storage item = items[id];
        return (item.name, item.description, item.pricePerDay, item.deposit, item.owner, item.isRented);
    }

    function getItemCount() public view returns (uint256) {
        return items.length;
    }

    // rate a neighbour 1-5 stars, one rating per person
    // the comment goes into the event log (cheaper than storing strings on-chain)
    function rateUser(address user, uint8 score, string memory comment) public {
        require(user != address(0), "invalid address");
        require(user != msg.sender, "cannot rate yourself");
        require(score >= 1 && score <= 5, "score must be between 1 and 5");
        require(!hasRated[msg.sender][user], "you already rated this person");

        hasRated[msg.sender][user] = true;
        ratings[user].totalScore += score;
        ratings[user].count += 1;

        emit UserRated(user, msg.sender, score, comment);
    }

    // returns the raw total and count, frontend divides them to get the average
    function getRating(address user) public view returns (uint256 totalScore, uint256 ratingCount) {
        Rating storage r = ratings[user];
        return (r.totalScore, r.count);
    }

    // in case tokens get stuck in the contract somehow, owner can pull them out
    function rescueTokens(uint256 amount) public onlyOwner {
        yoda.transfer(owner, amount);
    }
}
