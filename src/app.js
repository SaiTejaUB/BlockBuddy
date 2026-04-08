// this is the main frontend script
// it connects MetaMask to the smart contract and handles all the button clicks
//
// CONTRACT_ADDRESS comes from src/config.js which gets generated after you deploy
// run "npm run update-config" after deploying to update it automatically

var CONTRACT_ADDRESS = window.CONTRACT_ADDRESS;

// this is the ABI - basically a list of all the functions the contract has
// ethers.js needs this to know how to talk to the contract
// you have to keep this in sync with what's actually in BlockBuddy.sol
var CONTRACT_ABI = [
  "function postRequest(string title, string description, uint8 category, uint256 reward) public",
  "function acceptRequest(uint256 requestId) public",
  "function completeRequest(uint256 requestId) public",
  "function getRequest(uint256 requestId) public view returns (string, string, uint8, uint256, address, uint8)",
  "function getRequestCount() public view returns (uint256)",
  "function listItem(string name, string description, uint256 pricePerDay, uint256 deposit) public",
  "function rentItem(uint256 itemId, uint256 numDays) public",
  "function returnItem(uint256 itemId) public",
  "function getItem(uint256 itemId) public view returns (string, string, uint256, uint256, address, bool)",
  "function getItemCount() public view returns (uint256)",
  "function rateUser(address user, uint8 score, string comment) public",
  "function getRating(address user) public view returns (uint256 totalScore, uint256 ratingCount)",
  "function yoda() public view returns (address)"
];

// we only need approve() from the token contract
// before spending someone's tokens the contract needs their permission
var YODA_ABI = [
  "function approve(address spender, uint256 amount) public returns (bool)",
  "function balanceOf(address account) public view returns (uint256)",
  "function decimals() public view returns (uint8)"
];

var provider, signer, contract, yodaContract, yodaDecimals;
var selectedStar = 0; // tracks which star the user clicked in the rating UI

function getReadableError(err) {
  if (!err) return "something went wrong";
  if (err.reason) return err.reason;
  if (err.revert && err.revert.args && err.revert.args[0]) return err.revert.args[0];
  if (err.info && err.info.error && err.info.error.message) return err.info.error.message;
  if (err.shortMessage) return err.shortMessage;
  if (err.message) return err.message;
  return "something went wrong";
}

async function connectWallet() {
  if (!window.ethereum) {
    showStatus("MetaMask not found", "err");
    return;
  }

  try {
    // this pops open the MetaMask dialog asking the user to connect
    var accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner(); // signer = the connected wallet, used to send txs

    // make sure the user is on Sepolia before doing anything
    var network = await provider.getNetwork();
    if (network.chainId !== 11155111n) {
      showStatus("wrong network — please switch MetaMask to Sepolia testnet", "err");
      return;
    }

    contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

    // get the yoda token address from the main contract
    // we need a reference to it for approve() calls before token transfers
    var yodaAddress = await contract.yoda();
    yodaContract = new ethers.Contract(yodaAddress, YODA_ABI, signer);

    // read the actual decimals from the token so we parse/format amounts correctly
    yodaDecimals = await yodaContract.decimals();

    // show a shortened version of the address in the header
    document.getElementById("account-display").textContent = accounts[0].slice(0, 6) + "..." + accounts[0].slice(-4);
    document.getElementById("connect-btn").textContent = "connected";
    document.getElementById("connect-btn").disabled = true;
    showStatus("wallet connected!", "ok");
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

function showTab(name) {
  // hide all tabs then show the one that was clicked
  document.getElementById("tab-requests").classList.add("hidden");
  document.getElementById("tab-rentals").classList.add("hidden");
  document.getElementById("tab-ratings").classList.add("hidden");
  document.getElementById("tab-" + name).classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(function(b) { b.classList.remove("active"); });
  event.target.classList.add("active");
}

async function postRequest() {
  if (!contract) { showStatus("connect wallet first", "err"); return; }

  var title = document.getElementById("req-title").value.trim();
  var desc = document.getElementById("req-desc").value.trim();
  var cat = parseInt(document.getElementById("req-category").value);
  var reward = document.getElementById("req-reward").value.trim();

  if (!title || !desc) { showStatus("fill in title and description", "err"); return; }

  try {
    var rewardVal = reward ? ethers.parseUnits(reward, yodaDecimals) : 0n;

    // if there's a reward, we have to approve the transfer first
    // the contract calls transferFrom() which needs prior approval from the user
    if (rewardVal > 0) {
      var balance = await yodaContract.balanceOf(await signer.getAddress());
      if (balance < rewardVal) {
        showStatus("not enough YODA — you have " + ethers.formatUnits(balance, yodaDecimals) + " but need " + reward, "err");
        return;
      }
      showStatus("approving tokens...");
      var approveTx = await yodaContract.approve(CONTRACT_ADDRESS, rewardVal);
      await approveTx.wait();
    }

    showStatus("posting request...");
    var tx = await contract.postRequest(title, desc, cat, rewardVal);
    await tx.wait(); // wait for the transaction to be mined

    showStatus("request posted!", "ok");
    document.getElementById("req-title").value = "";
    document.getElementById("req-desc").value = "";
    document.getElementById("req-reward").value = "";
    loadRequests();
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

async function loadRequests() {
  var list = document.getElementById("requests-list");
  if (!contract) { list.innerHTML = "<p>connect wallet first</p>"; return; }

  list.innerHTML = "<p>loading...</p>";

  try {
    var count = Number(await contract.getRequestCount());
    if (count === 0) { list.innerHTML = "<p>no requests yet</p>"; return; }

    var categories = ["grocery run", "furniture/moving", "repairs", "other"];
    var statuses = ["open", "taken", "done"];

    list.innerHTML = "";
    for (var i = 0; i < count; i++) {
      var r = await contract.getRequest(i);
      var status = Number(r[5]); // 0=open, 1=taken, 2=done

      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML =
        "<div class='card-title'>" + r[0] + " <span class='badge " + statuses[status] + "'>" + statuses[status] + "</span></div>" +
        "<div class='card-desc'>" + r[1] + "</div>" +
        "<div class='card-meta'>category: " + categories[Number(r[2])] + " | reward: " + ethers.formatUnits(r[3], yodaDecimals) + " tokens</div>" +
        (status === 0 ? "<button class='accept-btn' onclick='acceptRequest(" + i + ")'>accept</button>" : "") +
        (status === 1 ? "<button onclick='markDone(" + i + ")'>mark complete</button>" : "");

      list.appendChild(card);
    }
  } catch (err) {
    list.innerHTML = "<p>error: " + err.message + "</p>";
  }
}

async function acceptRequest(id) {
  if (!contract) { showStatus("connect wallet first", "err"); return; }
  try {
    showStatus("accepting...");
    var tx = await contract.acceptRequest(id);
    await tx.wait();
    showStatus("accepted!", "ok");
    loadRequests();
  } catch (err) {
    var errorMessage = getReadableError(err);
    if (errorMessage === "cannot accept your own request") {
      showStatus("you can't accept your own request", "err");
    } else {
      showStatus("error: " + errorMessage, "err");
    }
  }
}

async function markDone(id) {
  if (!contract) { showStatus("connect wallet first", "err"); return; }
  try {
    showStatus("marking complete...");
    var tx = await contract.completeRequest(id);
    await tx.wait();
    showStatus("done!", "ok");
    loadRequests();
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

async function listItem() {
  if (!contract) { showStatus("connect wallet first", "err"); return; }

  var name = document.getElementById("rent-item").value.trim();
  var desc = document.getElementById("rent-desc").value.trim();
  var price = document.getElementById("rent-price").value.trim();
  var deposit = document.getElementById("rent-deposit").value.trim();

  if (!name || !price) { showStatus("name and price are required", "err"); return; }

  try {
    showStatus("listing item...");
    // ethers.parseEther converts a human-readable number like "5" to wei (5 * 10^18)
    var tx = await contract.listItem(name, desc, ethers.parseUnits(price, yodaDecimals), ethers.parseUnits(deposit || "0", yodaDecimals));
    await tx.wait();
    showStatus("item listed!", "ok");
    document.getElementById("rent-item").value = "";
    document.getElementById("rent-desc").value = "";
    document.getElementById("rent-price").value = "";
    document.getElementById("rent-deposit").value = "";
    loadItems();
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

async function loadItems() {
  var list = document.getElementById("items-list");
  if (!contract) { list.innerHTML = "<p>connect wallet first</p>"; return; }

  list.innerHTML = "<p>loading...</p>";

  try {
    var count = Number(await contract.getItemCount());
    if (count === 0) { list.innerHTML = "<p>no items listed yet</p>"; return; }

    list.innerHTML = "";
    for (var i = 0; i < count; i++) {
      var item = await contract.getItem(i);
      var isRented = item[5];

      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML =
        "<div class='card-title'>" + item[0] + " <span class='badge " + (isRented ? "taken" : "open") + "'>" + (isRented ? "rented" : "available") + "</span></div>" +
        "<div class='card-desc'>" + item[1] + "</div>" +
        "<div class='card-meta'>" + ethers.formatUnits(item[2], yodaDecimals) + " tokens/day | deposit: " + ethers.formatUnits(item[3], yodaDecimals) + " tokens</div>" +
        (!isRented
          ? "<input type='number' id='days-" + i + "' placeholder='how many days?' min='1' /> <button class='accept-btn' onclick='rentItem(" + i + ")'>rent</button>"
          : "<button onclick='returnItem(" + i + ")'>return item</button>");

      list.appendChild(card);
    }
  } catch (err) {
    list.innerHTML = "<p>error: " + getReadableError(err) + "</p>";
  }
}

async function rentItem(id) {
  if (!contract) { showStatus("connect wallet first", "err"); return; }

  var days = parseInt(document.getElementById("days-" + id).value);
  if (!days || days < 1) { showStatus("enter number of days", "err"); return; }

  try {
    var item = await contract.getItem(id);
    // total = (price per day * number of days) + deposit
    var totalCost = (item[2] * BigInt(days)) + item[3];

    var balance = await yodaContract.balanceOf(await signer.getAddress());
    if (balance < totalCost) {
      showStatus("not enough YODA — you have " + ethers.formatUnits(balance, yodaDecimals) + " but need " + ethers.formatUnits(totalCost, yodaDecimals), "err");
      return;
    }
    showStatus("approving tokens...");
    var approveTx = await yodaContract.approve(CONTRACT_ADDRESS, totalCost);
    await approveTx.wait();

    showStatus("renting...");
    var tx = await contract.rentItem(id, days);
    await tx.wait();
    showStatus("item rented!", "ok");
    loadItems();
  } catch (err) {
    var errorMessage = getReadableError(err);
    if (errorMessage === "cannot rent your own item") {
      showStatus("you can't rent your own item", "err");
    } else {
      showStatus("error: " + errorMessage, "err");
    }
  }
}

async function returnItem(id) {
  if (!contract) { showStatus("connect wallet first", "err"); return; }
  try {
    showStatus("returning...");
    var tx = await contract.returnItem(id);
    await tx.wait();
    showStatus("returned!", "ok");
    loadItems();
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

// highlights the stars up to whichever one was clicked
function setStar(n) {
  selectedStar = n;
  document.querySelectorAll(".star-btn").forEach(function(b, i) {
    b.classList.toggle("lit", i < n);
  });
  document.getElementById("star-count").textContent = n + " / 5";
}

async function submitRating() {
  if (!contract) { showStatus("connect wallet first", "err"); return; }

  var addr = document.getElementById("rate-address").value.trim();
  var comment = document.getElementById("rate-comment").value.trim();

  if (!addr) { showStatus("enter a wallet address", "err"); return; }
  if (selectedStar === 0) { showStatus("select a star rating", "err"); return; }

  try {
    showStatus("submitting...");
    var tx = await contract.rateUser(addr, selectedStar, comment);
    await tx.wait();
    showStatus("rating submitted!", "ok");
    document.getElementById("rate-address").value = "";
    document.getElementById("rate-comment").value = "";
    setStar(0);
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

async function lookupRating() {
  if (!contract) { showStatus("connect wallet first", "err"); return; }

  var addr = document.getElementById("lookup-address").value.trim();
  if (!addr) { showStatus("enter an address", "err"); return; }

  var resultBox = document.getElementById("rating-result");
  try {
    var data = await contract.getRating(addr);
    var total = Number(data[0]);
    var count = Number(data[1]);

    if (count === 0) { resultBox.textContent = "no ratings yet"; return; }

    var avg = (total / count).toFixed(1);

    // build a star display like ★★★☆☆
    var stars = "";
    for (var i = 0; i < 5; i++) stars += i < Math.round(avg) ? "★" : "☆";

    resultBox.innerHTML = "<strong>" + addr.slice(0, 6) + "..." + addr.slice(-4) + "</strong><br>" + stars + "<br>" + avg + " from " + count + " rating(s)";
  } catch (err) {
    resultBox.textContent = "error: " + getReadableError(err);
  }
}

// shows a status message at the top - type "ok" = green, "err" = red, blank = neutral
function showStatus(msg, type) {
  var bar = document.getElementById("status-bar");
  bar.textContent = msg;
  bar.className = type || "";
  bar.classList.remove("hidden");
}
