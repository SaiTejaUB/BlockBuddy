# BlockBuddy

A neighbourhood help app built on Ethereum. Residents can post help requests, rent out tools and items, and rate each other — all on-chain using a custom ERC-20 token called YODA.

---

## What's in this project

```
blockbuddy/
  contracts/          Solidity smart contracts
    BlockBuddy.sol    main contract (requests, rentals, ratings)
    YodaToken.sol     ERC-20 token used as the in-app currency
  ignition/
    modules/
      Deploy.ts       deployment script — deploys YodaToken then BlockBuddy
  scripts/
    update-config.js  reads the deployed address and writes src/config.js
  src/                frontend (plain HTML/CSS/JS, no framework needed)
    index.html
    style.css
    app.js
    config.js         auto-generated after deploy — do not edit manually
  test/
    BlockBuddy.test.ts  automated tests for the contract
  hardhat.config.ts   Hardhat config (networks, Solidity version)
  index.js            tiny Express server that serves the frontend
  .env.example        template for your environment variables
```

---

## Prerequisites

You need these installed before you start:

- **Node.js v18 or higher** — https://nodejs.org
  - check: `node --version`
- **MetaMask browser extension** — https://metamask.io
  - this is how you interact with the app in the browser

---

## Local development setup (no real money needed)

This runs everything on your own machine using a fake Ethereum network that Hardhat spins up for you.

### Step 1 — install dependencies

```bash
cd blockbuddy
npm install
```

This installs everything listed in `package.json` including Hardhat, ethers, and TypeScript.

### Step 2 — compile the contracts

```bash
npm run compile
```

This turns the `.sol` files in `contracts/` into bytecode that can be deployed. You'll see output in `artifacts/`.

### Step 3 — run the local blockchain

Open a terminal and run:

```bash
npm run node
```

Leave this running. It starts a fake Ethereum network at `http://127.0.0.1:8545` and prints 20 test accounts with their private keys. You'll need one of those keys in Step 5.

### Step 4 — deploy the contracts

Open a second terminal (keep the first one running) and run:

```bash
npm run deploy:local
```

This deploys `YodaToken` and `BlockBuddy` to your local network. You'll see output like:

```
Deployed Addresses
BlockBuddyDeploy#YodaToken  - 0x5FbDB2315678afecb367f032d93F642f64180aa3
BlockBuddyDeploy#BlockBuddy - 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512
```

### Step 5 — update the frontend config

Run this to write the deployed contract address into `src/config.js`:

```bash
npm run update-config
```

This reads the address from `ignition/deployments/chain-31337/deployed_addresses.json` (created by the previous step) and generates `src/config.js` automatically. You never have to copy-paste addresses manually.

### Step 6 — start the frontend server

```bash
npm start
```

Go to http://localhost:3000 and do a hard refresh (`Ctrl+Shift+R` on Windows/Linux, `Cmd+Shift+R` on Mac) any time you redeploy.

### Step 7 — connect MetaMask

MetaMask needs to know about your local network and have a funded test account:

**Add the local network to MetaMask:**
1. Open MetaMask → click the network dropdown → "Add a custom network"
2. Fill in:
   - Network name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency symbol: `ETH`
3. Save

**Import a test account:**
1. Go back to your first terminal (where `npm run node` is running)
2. Copy one of the private keys printed there
3. In MetaMask → click your account icon → "Import account"
4. Paste the private key

The test accounts come pre-loaded with 10,000 fake ETH, but the app uses YODA tokens (deployed by your contract). The deployer account gets 1,000,000 YODA on deploy.

**Connect in the app:**
- Click "connect wallet" in the top right
- MetaMask will ask you to approve — click confirm

---

## Running the tests

```bash
npm test
```

The tests deploy fresh contract instances and run through all the main flows: posting requests, accepting them, completing them, listing items for rent, renting, returning, and rating. You don't need the local node running for this — Hardhat handles it internally.

---

## Sepolia testnet deployment (optional)

This deploys to a public test network. You'll need a wallet with some Sepolia ETH (free from a faucet) and an RPC URL from Alchemy or Infura.

### Step 1 — create your .env file

```bash
cp .env.example .env
```

Open `.env` and fill in:

```
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID
PRIVATE_KEY=your_wallet_private_key_here
```

Where to get these:
- **RPC URL**: sign up free at https://alchemy.com or https://infura.io, create a project, copy the Sepolia endpoint
- **Private key**: export from MetaMask (Account → three dots → Account details → Export private key)
- **Sepolia ETH**: get free test ETH from https://sepoliafaucet.com

> Use a dedicated dev wallet, not your main wallet. Never commit `.env` — it's in `.gitignore`.

### Step 2 — deploy

```bash
npm run deploy:sepolia
```

### Step 3 — update the frontend config for Sepolia

Open `src/config.js` and paste in the BlockBuddy address from the deploy output:

```js
window.CONTRACT_ADDRESS = "0xYourDeployedAddressHere";
```

### Step 4 — start the server

```bash
npm start
```

In MetaMask, switch to the Sepolia network. The app will now talk to your Sepolia deployment.

---

## How the contract address gets into the frontend

The contract address changes every time you redeploy. Instead of hardcoding it, we automate it:

1. `npm run deploy:local` → Hardhat writes the address to `ignition/deployments/chain-31337/deployed_addresses.json`
2. `npm run update-config` → our script reads that file and generates `src/config.js`
3. `src/index.html` loads `config.js` before `app.js`, so `window.CONTRACT_ADDRESS` is set
4. `src/app.js` reads `window.CONTRACT_ADDRESS` to connect to the contract

`src/config.js` is in `.gitignore` because it contains a machine-specific address. Every teammate runs `update-config` after deploying.

---

## Troubleshooting

**MetaMask shows the wrong network or nonce errors**
- Reset your MetaMask account: Settings → Advanced → Clear activity tab data
- This happens when you restart the hardhat node (it gets a fresh chain, MetaMask remembers the old one)

**"Contract address not set" or transactions fail immediately**
- Make sure you ran `npm run update-config` after deploying
- Check that `src/config.js` exists and has a real address in it

**deploy:local fails with "no network named localhost"**
- Make sure `npm run node` is running in another terminal first

**"insufficient funds" for a transaction**
- Your test account needs YODA tokens to post requests or rent items
- The deployer account has 1M YODA — use that account, or have it send tokens to others via the `distribute` function on the YodaToken contract (callable from Hardhat console)
