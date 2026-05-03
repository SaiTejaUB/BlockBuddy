// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

// main blockbuddy contract
// kinda just keeps the requests, rentals, and ratings all in one place
contract BlockBuddy {

    IERC20 public yoda; // class yoda token, using the normal erc20 interface
    // help request someone posts
    // category: 0=grocery, 1=furniture/moving, 2=repairs, 3=other
    // status: 0=open, 1=taken, 2=done
    struct Request {
        string title;
        string description;
        uint8 category;
        uint256 reward;  // yoda amount, can be 0 too
        address poster;
        address helper;  // person who accepted it
        uint8 status;
    }

    // item/product somebody listed for renting
    struct Item {
        string name;
        string description;
        uint256 pricePerDay;
        uint256 deposit;      // sits here until the item gets returned
        address owner;
        address renter;       // current renter, or zero address if open
        uint256 rentedUntil;  // timestamp for when rental should be over
        bool isRented;
    }

    // simple rating math, frontend divides total / count
    struct Rating {
        uint256 totalScore;
        uint256 count;
    }

    // using arrays as the tiny on-chain "db"
    // the array index is also the product/request id in the ui
    Request[] public requests;
    Item[] public items;

    // wallet -> rating totals
    mapping(address => Rating) public ratings;

    // keeps one wallet from rating the same wallet over and over
    mapping(address => mapping(address => bool)) public hasRated;

    // events are nice for logs/history without storing every little thing
    event RequestPosted(uint256 indexed id, address indexed poster, string title, uint256 reward);
    event RequestAccepted(uint256 indexed id, address indexed helper);
    event RequestCompleted(uint256 indexed id);
    event ItemListed(uint256 indexed id, address indexed owner, string name);
    event ItemRented(uint256 indexed id, address indexed renter, uint256 numDays);
    event ItemReturned(uint256 indexed id);
    event UserRated(address indexed rated, address indexed rater, uint8 score, string comment);

    modifier requestExists(uint256 id) {
        require(id < requests.length, "request does not exist");
        _;
    }

    modifier itemExists(uint256 id) {
        require(id < items.length, "item does not exist");
        _;
    }

    // yodaAddress is the class token on sepolia, or local token in tests
    constructor(address yodaAddress) {
        yoda = IERC20(yodaAddress);
    }

    // anyone can post a request
    // if reward > 0, frontend has to approve first or transferFrom will fail
    function postRequest(
        string memory title,
        string memory description,
        uint8 category,
        uint256 reward
    ) public {
        require(bytes(title).length > 0, "title required");
        require(category <= 3, "invalid category");

        if (reward > 0) {
            // pull the reward into this contract so it can pay the helper later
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
            helper: address(0), // no helper yet
            status: 0
        }));

        emit RequestPosted(requests.length - 1, msg.sender, title, reward);
    }

    // someone takes the request
    function acceptRequest(uint256 id) public requestExists(id) {
        Request storage req = requests[id];
        require(req.status == 0, "request is not open");
        require(req.poster != msg.sender, "cannot accept your own request");

        req.helper = msg.sender;
        req.status = 1;

        emit RequestAccepted(id, msg.sender);
    }

    // poster marks it done, then the reward gets paid out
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

    // read one request by its array id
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

    // list an item/product, price is per day in yoda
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

    // renter pays rental fee + deposit up front
    // owner gets the fee now, deposit hangs out here until returnItem
    function rentItem(uint256 id, uint256 numDays) public itemExists(id) {
        Item storage item = items[id];
        require(!item.isRented, "item is already rented");
        require(item.owner != msg.sender, "cannot rent your own item");
        require(numDays > 0, "must rent for at least 1 day");

        uint256 totalCost = (item.pricePerDay * numDays) + item.deposit;

        // renter has to approve this amount first, same erc20 pattern
        require(
            yoda.transferFrom(msg.sender, address(this), totalCost),
            "token transfer failed - did you approve first?"
        );

        // pay the owner for the rental days now
        // deposit stays in the contract for the return flow
        yoda.transfer(item.owner, item.pricePerDay * numDays);

        item.renter = msg.sender;
        item.isRented = true;
        item.rentedUntil = block.timestamp + (numDays * 1 days);

        emit ItemRented(id, msg.sender, numDays);
    }

    // renter returns it and gets the deposit back
    function returnItem(uint256 id) public itemExists(id) {
        Item storage item = items[id];
        require(item.isRented, "item is not rented");
        require(item.renter == msg.sender, "you are not the renter");

        if (item.deposit > 0) {
            yoda.transfer(item.renter, item.deposit);
        }

        // make the listing available again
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

    // basic 1-5 rating, one rating per rater/rated pair
    // comment only goes in the event log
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

    // frontend does the avg math from these two numbers
    function getRating(address user) public view returns (uint256 totalScore, uint256 ratingCount) {
        Rating storage r = ratings[user];
        return (r.totalScore, r.count);
    }

}
