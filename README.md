# BlockBuddy

BlockBuddy is a small neighborhood marketplace dapp on Ethereum Sepolia. People can connect a wallet, post help requests with optional YODA rewards, list items/tools for rent, pay with the class YODA token, return rented items to get deposits back, and rate other wallets after interacting.

The live version uses the class YODA token on Sepolia:

```text
0xbd27d0b7F9fedb5A2A2C3ceF5dC9c70f3CF64Af2
```

The current BlockBuddy contract address is generated into `src/config.js` after deploy. That file is ignored by git because it changes whenever the contract is redeployed.

## what it does

- help requests: a poster can lock a YODA reward in the contract, another wallet can accept, and the poster can mark it complete to pay the helper.
- rentals/products: a user can list an item with a visible Product ID, daily price, and deposit. A renter pays the rental cost plus deposit in YODA.
- deposit return: the rental fee goes to the item owner, while the deposit stays in the contract until the renter returns the item.
- ratings: users can rate wallets 1-5 stars and leave comments. The comments are stored in `UserRated` event logs and shown in the UI.
- wallet visibility: request/rental cards show the relevant wallet addresses and include quick rate buttons to make the rating flow less annoying.
- comments feed: the ratings tab can load recent rating comments from on-chain events.

## project layout

```text
contracts/
  BlockBuddy.sol        main marketplace contract
  YodaToken.sol         local test token only, not used for Sepolia

ignition/modules/
  Deploy.ts            local deploy with fake YODA
  DeploySepolia.ts     Sepolia deploy using the class YODA token

scripts/
  update-config.js     reads Ignition output and writes src/config.js

src/
  index.html           frontend markup
  style.css            frontend styling
  app.js               MetaMask + ethers frontend logic
  config.js            generated after deploy, gitignored

test/
  BlockBuddy.test.ts   Hardhat tests

index.js               tiny Express server for the frontend
hardhat.config.ts      compile, test, and deployment config
```

## design notes

YODA was provided as an external class token, so BlockBuddy uses the standard `IERC20` interface instead of owning or changing the token contract. Payments use the normal ERC-20 `approve` plus `transferFrom` pattern: the user approves BlockBuddy, then BlockBuddy pulls exactly the needed amount during the action.

The frontend reads `decimals()` from the YODA token instead of assuming 18 decimals. This matters because the Sepolia YODA token uses 2 decimals, while the local test token uses the usual 18.

For rentals, deposits are held in the BlockBuddy contract and returned through `returnItem`. There is no owner/admin rescue withdrawal in the final contract, so deposits and rewards are not withdrawable by the deployer.

Product/request identifiers are the array indexes in the contract. The UI shows them as `Product ID #...` and `Request ID #...`, which lines up with the project requirement for visible item identifiers.

Ratings are intentionally simple: a wallet can rate another wallet once, and the written comment is emitted as an event instead of stored in contract storage. The UI reads those `UserRated` logs to show recent comments.

## prerequisites

- Node.js v18+
- MetaMask
- Sepolia ETH for gas
- YODA tokens on Sepolia for paid actions
- an RPC URL from Alchemy, Infura, or another Sepolia RPC provider

## first-time Sepolia setup

Install dependencies:

```bash
npm install
```

Create `.env`:

```bash
cp .env.example .env
```

Fill in:

```env
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=your_wallet_private_key_without_0x_prefix
```

Use a dev wallet, not your main wallet. `.env` is gitignored and should never be committed.

Compile:

```bash
npm run compile
```

Deploy to Sepolia:

```bash
npm run deploy:sepolia
```

Hardhat/Ignition will ask you to confirm the Sepolia network. Type `yes`.

After deployment, generate the frontend config:

```bash
npm run update-config:sepolia
```

This writes the new BlockBuddy address into `src/config.js`.

Start the frontend server:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

Switch MetaMask to Sepolia and connect.

## clean redeploy / replacing the live app address

Ethereum contracts cannot be overwritten at the same address. A redeploy always creates a new contract address. To "replace" the app, deploy a fresh contract and regenerate `src/config.js` so the frontend points to the new one.

If the contract code changed and Ignition says something like `reconciliation failed` or `artifact bytecodes have been changed`, delete the old local Ignition deployment record first:

```bash
rm -rf ignition/deployments/chain-11155111
```

Then redeploy normally:

```bash
npm run compile
npm run deploy:sepolia
npm run update-config:sepolia
```

Check that `npm run update-config:sepolia` prints a new contract address. If it still prints the old one, the frontend is still pointing at the old contract and old on-chain history will still show.

After updating config, restart the server:

```bash
npm start
```

Then hard refresh the browser with `Ctrl+Shift+R`.

## running on a domain

The frontend is just served from Express on port `3000`, so it works fine behind a Cloudflare Tunnel or similar reverse tunnel.

Local server:

```bash
npm start
```

Tunnel target:

```text
http://localhost:3000
```

The domain only serves the frontend. Wallet signing and blockchain transactions still happen through the user's MetaMask in their browser.

## local testing

Run the automated tests:

```bash
npm test
```

The tests deploy fresh local contracts and cover posting requests, accepting/completing requests, listing/renting/returning items, deposit refunds, and ratings.

Hardhat is still used for compile, tests, and deployment. The live app itself does not need a local Hardhat node once the contract is deployed to Sepolia.

## optional local chain flow

There is a local deployment module with a fake local `YodaToken` for development/testing:

```bash
npm run node
```

In another terminal:

```bash
npm run deploy:local
npm run update-config
npm start
```

The current frontend is mainly aimed at the Sepolia demo, so the main recommended path for the final project is the Sepolia flow above.

## frontend config

`src/config.js` is generated and gitignored because the deployed contract address can change.

After every deploy, run:

```bash
npm run update-config:sepolia
```

That writes:

```js
window.CONTRACT_ADDRESS = "..."
```

The app reads that address, connects to BlockBuddy, then asks BlockBuddy which YODA token it uses.

## demo flow

Use two MetaMask accounts for the cleanest demo:

1. account A lists an item or posts a request.
2. account B rents the item or accepts the request.
3. account A/B can rate the other wallet using the visible wallet address/rate buttons.
4. the ratings tab can show both the average score and recent rating comments.

For rentals, the UI shows the Product ID and a confirmation message when the item is rented. For requests, the UI shows the Request ID and wallet addresses for the poster/helper.

## troubleshooting

If the app shows old requests/items after redeploying, `src/config.js` is probably still pointing at the old contract address. Run:

```bash
npm run update-config:sepolia
```

Then restart `npm start` and hard refresh.

If `deploy:sepolia` fails with an Ignition reconciliation/bytecode message, remove the local deployment record:

```bash
rm -rf ignition/deployments/chain-11155111
```

Then deploy again.

If MetaMask says wrong network, switch to Sepolia.

If a paid action says not enough YODA, make sure the connected wallet has YODA and that the YODA token is imported in MetaMask.

If you try to accept your own request or rent your own item, the contract rejects it by design. Use a second wallet for those actions.

If comments do not show, connect a wallet first and click `refresh comments` in the ratings tab. Comments come from event logs, so they only exist after someone submits a rating with a comment.

## submission notes

Do not commit:

- `.env`
- `node_modules/`
- `artifacts/`
- `cache/`
- `typechain-types/`
- `ignition/deployments/`
- `src/config.js`

Those are already covered by `.gitignore`.

The public YODA token address and public deployed BlockBuddy address are okay to show. Private keys and real RPC keys are not.
