# BlockBuddy

A neighbourhood help app built on Ethereum. Residents can post help requests, rent out tools and items, and rate each other — all on-chain using YODA tokens.

**Live on Sepolia testnet** — uses the real YODA token (`0xbd27d0b7F9fedb5A2A2C3ceF5dC9c70f3CF64Af2`).

---

## What's in this project

```
blockbuddy/
  contracts/
    BlockBuddy.sol      main contract (requests, rentals, ratings)
    YodaToken.sol       ERC-20 used only for local test deployments
  ignition/
    modules/
      Deploy.ts         local deploy — deploys a test YodaToken + BlockBuddy
      DeploySepolia.ts  Sepolia deploy — uses real YODA, deploys only BlockBuddy
  scripts/
    update-config.js    reads deployed address and writes src/config.js
  src/
    index.html
    style.css
    app.js
    config.js           auto-generated after deploy — do not edit manually
  test/
    BlockBuddy.test.ts  automated contract tests
  hardhat.config.ts     Hardhat config (networks, Solidity version)
  index.js              tiny Express server that serves the frontend
  .env.example          template for environment variables
```

---

## Prerequisites

- **Node.js v18+** — https://nodejs.org (`node --version` to check)
- **MetaMask** — https://metamask.io
- **YODA tokens** on Sepolia to post rewarded requests or rent items

---

## Sepolia setup (main flow — uses real YODA)

This is the primary way to run BlockBuddy. It connects to the real YODA token on Sepolia testnet.

### Step 1 — install dependencies

```bash
npm install
```

### Step 2 — create your .env file

```bash
cp .env.example .env
```

Open `.env` and fill in:

```
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=your_wallet_private_key_without_0x_prefix
```

- **RPC URL**: free from https://alchemy.com or https://infura.io — create a project, select Ethereum Sepolia, copy the HTTPS endpoint
- **Private key**: MetaMask → account icon → Account Details → Export Private Key
- **Sepolia ETH** (for gas): https://sepoliafaucet.com

> Use a dedicated dev wallet. Never commit `.env` — it's in `.gitignore`.

### Step 3 — compile and deploy

```bash
npm run compile
npm run deploy:sepolia
```

`deploy:sepolia` uses `DeploySepolia.ts` which skips deploying a new token and passes the real YODA address directly to BlockBuddy's constructor. You'll see the deployed BlockBuddy address in the output.

### Step 4 — sync the address to the frontend

```bash
npm run update-config:sepolia
```

This reads `ignition/deployments/chain-11155111/deployed_addresses.json` and writes `src/config.js` automatically.

### Step 5 — start the app

```bash
npm start
```

Open http://localhost:3000. In MetaMask, switch to **Sepolia** (Settings → Advanced → Show test networks if you don't see it). Click **connect wallet**.

The app reads the YODA token address and its decimals (2) directly from the deployed contract at connect time, so token amounts display and calculate correctly.

---

## Local development setup (fake token, no real money)

For development without needing Sepolia ETH or real YODA. Uses a locally deployed test token.

### Step 1 — install and compile

```bash
npm install
npm run compile
```

### Step 2 — start the local blockchain

```bash
npm run node
```

Leave this running. It starts a local Ethereum network at `http://127.0.0.1:8545` and prints 20 test accounts with private keys.

### Step 3 — deploy locally

In a second terminal:

```bash
npm run deploy:local
```

This deploys a fresh test YodaToken (1M supply to deployer) and BlockBuddy pointing at it.

### Step 4 — sync the frontend config

```bash
npm run update-config
```

### Step 5 — start the server and connect MetaMask

```bash
npm start
```

Add the local network to MetaMask:
- Network name: `Hardhat Local`
- RPC URL: `http://127.0.0.1:8545`
- Chain ID: `31337`
- Currency symbol: `ETH`

Import a test account by copying one of the private keys printed by `npm run node` into MetaMask (account icon → Import account).

The deployer account has 1M test YODA. Open http://localhost:3000 and connect.

---

## Running the tests

```bash
npm test
```

Tests deploy their own fresh contract instances (with a local test token) and cover all main flows: posting requests, accepting, completing with payout, listing items, renting, returning with deposit refund, and ratings. No local node needed — Hardhat handles it internally.

---

## How the contract address gets into the frontend

The contract address changes every time you redeploy. Instead of hardcoding it:

1. `npm run deploy:sepolia` → Hardhat writes address to `ignition/deployments/chain-11155111/deployed_addresses.json`
2. `npm run update-config:sepolia` → script reads that file and generates `src/config.js`
3. `index.html` loads `config.js` before `app.js`, so `window.CONTRACT_ADDRESS` is ready
4. `app.js` uses `window.CONTRACT_ADDRESS` to connect, then calls `contract.yoda()` to get the token address dynamically

`src/config.js` is gitignored because it's machine/deployment-specific. Run `update-config` after every redeploy.

---

## YODA token

The real YODA token on Sepolia has **2 decimals** (not the standard 18). The app reads the decimals directly from the token contract on connect and uses them for all amount parsing and display, so what you type is what gets charged.

- Contract: `0xbd27d0b7F9fedb5A2A2C3ceF5dC9c70f3CF64Af2` on Sepolia
- To see your balance in MetaMask: Import token → paste that address

---

## Troubleshooting

**"wrong network" error on connect**
- Switch MetaMask to Sepolia. Go to Settings → Advanced → Show test networks if it's not visible.

**"not enough YODA" before MetaMask even opens**
- The app checks your balance upfront. Import the YODA token into MetaMask to see your balance, and make sure the connected account is the one holding tokens.

**"you can't accept your own request"**
- You need a second wallet/account on Sepolia to accept requests you posted. Switch accounts in MetaMask.

**Blank page or "contract not found" errors**
- Make sure `src/config.js` exists and has a real address. Run `npm run update-config:sepolia` if missing.
- Hard refresh the page: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows/Linux).

**MetaMask nonce errors on local network**
- Reset the account: Settings → Advanced → Clear activity tab data. Happens when you restart the Hardhat node.

**deploy:local fails with "no network named localhost"**
- `npm run node` must be running in another terminal first.

**need to send test YODA to another local account**
- The deployer account gets 1M test YODA on local deploy. To send some to another account, use the Hardhat console:
  ```bash
  npx hardhat console --network localhost
  ```
  ```js
  const token = await ethers.getContractAt("YodaToken", "0xYODA_ADDRESS")
  await token.distribute("0xRECIPIENT", ethers.parseUnits("1000", 18))
  ```
