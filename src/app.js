// main frontend stuff
// connects metamask, talks to the contract, wires up the buttons
//
// CONTRACT_ADDRESS comes from config.js after deploy/update-config

var CONTRACT_ADDRESS = window.CONTRACT_ADDRESS;

// tiny hand-written abi, just the funcs the ui uses
// if BlockBuddy.sol changes, this has to match it
var CONTRACT_ABI = [
  "function postRequest(string title, string description, uint8 category, uint256 reward) public",
  "function acceptRequest(uint256 requestId) public",
  "function completeRequest(uint256 requestId) public",
  "function getRequest(uint256 requestId) public view returns (string, string, uint8, uint256, address, uint8)",
  "function getRequestCount() public view returns (uint256)",
  "function requests(uint256 requestId) public view returns (string, string, uint8, uint256, address, address, uint8)",
  "function listItem(string name, string description, uint256 pricePerDay, uint256 deposit) public",
  "function rentItem(uint256 itemId, uint256 numDays) public",
  "function returnItem(uint256 itemId) public",
  "function getItem(uint256 itemId) public view returns (string, string, uint256, uint256, address, bool)",
  "function getItemCount() public view returns (uint256)",
  "function items(uint256 itemId) public view returns (string, string, uint256, uint256, address, address, uint256, bool)",
  "function rateUser(address user, uint8 score, string comment) public",
  "function getRating(address user) public view returns (uint256 totalScore, uint256 ratingCount)",
  "function yoda() public view returns (address)",
  "event UserRated(address indexed rated, address indexed rater, uint8 score, string comment)"
];

// only using the erc20 bits needed for yoda payments
var YODA_ABI = [
  "function approve(address spender, uint256 amount) public returns (bool)",
  "function balanceOf(address account) public view returns (uint256)",
  "function decimals() public view returns (uint8)"
];

var provider, signer, contract, yodaContract, yodaDecimals, connectedAccount;
var selectedStar = 0; // what the user picked in the star ui

function getReadableError(err) {
  if (!err) return "something went wrong";
  if (err.reason) return err.reason;
  if (err.revert && err.revert.args && err.revert.args[0]) return err.revert.args[0];
  if (err.info && err.info.error && err.info.error.message) return err.info.error.message;
  if (err.shortMessage) return err.shortMessage;
  if (err.message) return err.message;
  return "something went wrong";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function isZeroAddress(addr) {
  return !addr || addr.toLowerCase() === "0x0000000000000000000000000000000000000000";
}

function shortAddress(addr) {
  if (isZeroAddress(addr)) return "none yet";
  return addr.slice(0, 6) + "..." + addr.slice(-4);
}

function canRateAddress(addr) {
  return !isZeroAddress(addr) && (!connectedAccount || addr.toLowerCase() !== connectedAccount.toLowerCase());
}

function walletRow(label, addr) {
  var displayAddr = isZeroAddress(addr) ? "none yet" : addr;
  var rateBtn = canRateAddress(addr)
    ? " <button class='mini-btn' onclick=\"useRatingTarget('" + addr + "')\">rate</button>"
    : "";

  return "<div class='wallet-row'>" +
    "<span class='wallet-label'>" + label + "</span>" +
    "<code class='wallet-address' title='" + addr + "'>" + displayAddr + "</code>" +
    rateBtn +
    "</div>";
}

function useRatingTarget(addr) {
  document.getElementById("rate-address").value = addr;
  showTab("ratings");
  showStatus("rating target set: " + shortAddress(addr), "ok");
}

async function connectWallet() {
  if (!window.ethereum) {
    showStatus("MetaMask not found", "err");
    return;
  }

  try {
    // ask metamask for the user's wallet
    var accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    connectedAccount = accounts[0];
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner(); // connected wallet, used for txs

    // this demo is sepolia only
    var network = await provider.getNetwork();
    if (network.chainId !== 11155111n) {
      showStatus("wrong network — please switch MetaMask to Sepolia testnet", "err");
      return;
    }

    contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);

    // get yoda from the marketplace contract, then talk to yoda too
    var yodaAddress = await contract.yoda();
    yodaContract = new ethers.Contract(yodaAddress, YODA_ABI, signer);

    // class yoda has 2 decimals, local token has 18, so read it instead of guessing
    yodaDecimals = await yodaContract.decimals();

    // short address in the header
    document.getElementById("account-display").textContent = shortAddress(accounts[0]);
    document.getElementById("connect-btn").textContent = "connected";
    document.getElementById("connect-btn").disabled = true;
    showStatus("wallet connected!", "ok");
    loadRatingComments();
  } catch (err) {
    showStatus("error: " + getReadableError(err), "err");
  }
}

function showTab(name) {
  // hide all tabs then show the one clicked
  document.getElementById("tab-requests").classList.add("hidden");
  document.getElementById("tab-rentals").classList.add("hidden");
  document.getElementById("tab-ratings").classList.add("hidden");
  document.getElementById("tab-" + name).classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(function(b) { b.classList.remove("active"); });
  var clicked = typeof event !== "undefined" && event && event.target
    ? event.target
    : document.querySelector(".nav-btn[data-tab='" + name + "']");
  if (clicked) clicked.classList.add("active");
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

    // reward payments need approve first, bc the contract pulls yoda with transferFrom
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
    await tx.wait(); // wait for it to actually land on-chain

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
      var r = await contract.requests(i);
      var status = Number(r[6]); // 0=open, 1=taken, 2=done
      var poster = r[4];
      var helper = r[5];

      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML =
        "<div class='card-title'><span class='product-id'>Request ID #" + i + "</span>" + escapeHtml(r[0]) + " <span class='badge " + statuses[status] + "'>" + statuses[status] + "</span></div>" +
        "<div class='card-desc'>" + escapeHtml(r[1]) + "</div>" +
        "<div class='card-meta'>category: " + categories[Number(r[2])] + " | reward: " + ethers.formatUnits(r[3], yodaDecimals) + " tokens</div>" +
        "<div class='wallet-lines'>" +
          walletRow("poster", poster) +
          walletRow("helper", helper) +
        "</div>" +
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
    // parse with yodaDecimals, not hardcoded 18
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
      var item = await contract.items(i);
      var owner = item[4];
      var renter = item[5];
      var isRented = item[7];

      var card = document.createElement("div");
      card.className = "card";
      card.innerHTML =
        "<div class='card-title'><span class='product-id'>Product ID #" + i + "</span>" + escapeHtml(item[0]) + " <span class='badge " + (isRented ? "taken" : "open") + "'>" + (isRented ? "rented" : "available") + "</span></div>" +
        "<div class='card-desc'>" + escapeHtml(item[1]) + "</div>" +
        "<div class='card-meta'>" + ethers.formatUnits(item[2], yodaDecimals) + " tokens/day | deposit: " + ethers.formatUnits(item[3], yodaDecimals) + " tokens</div>" +
        "<div class='wallet-lines'>" +
          walletRow("owner", owner) +
          walletRow("renter", renter) +
        "</div>" +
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
    // total = rental days + deposit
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
    showStatus("rental confirmed: Product ID #" + id + " rented to your wallet for " + days + " day(s)", "ok");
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

// light up the stars through the one clicked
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
    loadRatingComments();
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

    // build the little star text display
    var stars = "";
    for (var i = 0; i < 5; i++) stars += i < Math.round(avg) ? "★" : "☆";

    resultBox.innerHTML = "<strong>" + addr.slice(0, 6) + "..." + addr.slice(-4) + "</strong><br>" + stars + "<br>" + avg + " from " + count + " rating(s)";
  } catch (err) {
    resultBox.textContent = "error: " + getReadableError(err);
  }
}

async function loadRatingComments() {
  var list = document.getElementById("comments-list");
  if (!list) return;
  if (!contract) { list.innerHTML = "<p>connect wallet first</p>"; return; }

  list.innerHTML = "<p>loading...</p>";

  try {
    var filter = contract.filters.UserRated();
    var events = await contract.queryFilter(filter, 0, "latest");

    if (events.length === 0) {
      list.innerHTML = "<p>no rating comments yet</p>";
      return;
    }

    list.innerHTML = "";
    events.slice(-10).reverse().forEach(function(ev) {
      var rated = ev.args.rated;
      var rater = ev.args.rater;
      var score = Number(ev.args.score);
      var comment = ev.args.comment || "(no comment)";

      var row = document.createElement("div");
      row.className = "comment-card";
      row.innerHTML =
        "<div class='comment-top'>" +
          "<span class='badge open'>" + score + " / 5</span>" +
          "<button class='mini-btn' onclick=\"useRatingTarget('" + rated + "')\">rate same wallet</button>" +
        "</div>" +
        "<div class='comment-text'>" + escapeHtml(comment) + "</div>" +
        "<div class='wallet-lines'>" +
          walletRow("rated", rated) +
          walletRow("rater", rater) +
        "</div>";

      list.appendChild(row);
    });
  } catch (err) {
    list.innerHTML = "<p>error: " + getReadableError(err) + "</p>";
  }
}

// status msg at the top, ok=green, err=red
function showStatus(msg, type) {
  var bar = document.getElementById("status-bar");
  bar.textContent = msg;
  bar.className = type || "";
  bar.classList.remove("hidden");
}
