import { expect } from "chai";
import { ethers } from "hardhat";

// these tests deploy fresh contracts for every single test (beforeEach)
// that way each test starts clean and they don't interfere with each other

describe("BlockBuddy", function () {

  var yoda: any;
  var blockBuddy: any;
  var owner: any;  // the deployer wallet
  var user1: any;  // test neighbour 1
  var user2: any;  // test neighbour 2

  // this runs before every test - deploys both contracts and gives users some tokens
  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners(); // hardhat gives us fake wallets

    var YodaToken = await ethers.getContractFactory("YodaToken");
    yoda = await YodaToken.deploy(1_000_000);

    var BlockBuddy = await ethers.getContractFactory("BlockBuddy");
    blockBuddy = await BlockBuddy.deploy(await yoda.getAddress());

    // give each test user 10,000 tokens so they can actually do stuff
    await yoda.distribute(user1.address, 10_000);
    await yoda.distribute(user2.address, 10_000);
  });

  it("mints 1 million yoda to deployer", async function () {
    var balance = await yoda.balanceOf(owner.address);
    expect(balance).to.be.gt(0);
  });

  it("distributes tokens to users", async function () {
    var bal1 = await yoda.balanceOf(user1.address);
    expect(bal1).to.equal(ethers.parseEther("10000"));
  });

  it("posts a request with no reward", async function () {
    await blockBuddy.connect(user1).postRequest("grocery run", "need milk and eggs", 0, 0);
    var count = await blockBuddy.getRequestCount();
    expect(count).to.equal(1);
  });

  it("posts a request with a yoda reward", async function () {
    var reward = ethers.parseEther("50");
    // have to approve before posting, otherwise the contract can't pull the tokens
    await yoda.connect(user1).approve(await blockBuddy.getAddress(), reward);
    await blockBuddy.connect(user1).postRequest("help moving sofa", "3rd floor no elevator", 1, reward);

    var [title, , , rewardOut] = await blockBuddy.getRequest(0);
    expect(title).to.equal("help moving sofa");
    expect(rewardOut).to.equal(reward);
  });

  it("user2 can accept a request", async function () {
    await blockBuddy.connect(user1).postRequest("grocery run", "just bread", 0, 0);
    await blockBuddy.connect(user2).acceptRequest(0);

    var [, , , , , status] = await blockBuddy.getRequest(0);
    expect(status).to.equal(1); // 1 = taken
  });

  it("poster can complete a request and reward is paid out", async function () {
    var reward = ethers.parseEther("100");
    await yoda.connect(user1).approve(await blockBuddy.getAddress(), reward);
    await blockBuddy.connect(user1).postRequest("fix shelf", "needs drill", 2, reward);
    await blockBuddy.connect(user2).acceptRequest(0);

    var balBefore = await yoda.balanceOf(user2.address);
    await blockBuddy.connect(user1).completeRequest(0); // user1 (poster) marks it done
    var balAfter = await yoda.balanceOf(user2.address);

    expect(balAfter - balBefore).to.equal(reward); // user2 got paid
  });

  it("user1 can list an item", async function () {
    await blockBuddy.connect(user1).listItem("power drill", "bosch 18v", ethers.parseEther("10"), ethers.parseEther("50"));
    var count = await blockBuddy.getItemCount();
    expect(count).to.equal(1);
  });

  it("user2 can rent an item", async function () {
    await blockBuddy.connect(user1).listItem("ladder", "6ft step ladder", ethers.parseEther("5"), ethers.parseEther("20"));

    // 5 tokens/day * 2 days + 20 deposit = 30 total
    var totalCost = ethers.parseEther("30");
    await yoda.connect(user2).approve(await blockBuddy.getAddress(), totalCost);
    await blockBuddy.connect(user2).rentItem(0, 2);

    var [, , , , , isRented] = await blockBuddy.getItem(0);
    expect(isRented).to.equal(true);
  });

  it("deposit is returned when item is returned", async function () {
    var deposit = ethers.parseEther("20");
    await blockBuddy.connect(user1).listItem("tent", "2 person tent", ethers.parseEther("5"), deposit);

    var totalCost = ethers.parseEther("25"); // 5 * 1 day + 20 deposit
    await yoda.connect(user2).approve(await blockBuddy.getAddress(), totalCost);
    await blockBuddy.connect(user2).rentItem(0, 1);

    var balBefore = await yoda.balanceOf(user2.address);
    await blockBuddy.connect(user2).returnItem(0);
    var balAfter = await yoda.balanceOf(user2.address);

    expect(balAfter - balBefore).to.equal(deposit); // should get deposit back
  });

  it("user1 can rate user2", async function () {
    await blockBuddy.connect(user1).rateUser(user2.address, 5, "great neighbour!");
    var [total, count] = await blockBuddy.getRating(user2.address);
    expect(total).to.equal(5);
    expect(count).to.equal(1);
  });

  it("cannot rate same person twice", async function () {
    await blockBuddy.connect(user1).rateUser(user2.address, 4, "helpful");
    await expect(
      blockBuddy.connect(user1).rateUser(user2.address, 3, "again")
    ).to.be.revertedWith("you already rated this person");
  });

  it("cannot rate yourself", async function () {
    await expect(
      blockBuddy.connect(user1).rateUser(user1.address, 5, "im great")
    ).to.be.revertedWith("cannot rate yourself");
  });

});
