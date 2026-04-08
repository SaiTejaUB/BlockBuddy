import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// Sepolia deploy - uses the real YODA token instead of deploying a new one
// the token already exists at this address on Sepolia testnet
const REAL_YODA_ADDRESS = "0xbd27d0b7F9fedb5A2A2C3ceF5dC9c70f3CF64Af2";

export default buildModule("BlockBuddyDeploy", (m) => {
  // skip deploying YodaToken - just pass the existing one to BlockBuddy
  const blockBuddy = m.contract("BlockBuddy", [REAL_YODA_ADDRESS]);

  return { blockBuddy };
});
