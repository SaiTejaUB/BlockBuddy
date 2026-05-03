import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// sepolia deploy
// use the class yoda token instead of deploying our own
const REAL_YODA_ADDRESS = "0xbd27d0b7F9fedb5A2A2C3ceF5dC9c70f3CF64Af2";

export default buildModule("BlockBuddyDeploy", (m) => {
  // just pass the existing yoda addr into blockbuddy
  const blockBuddy = m.contract("BlockBuddy", [REAL_YODA_ADDRESS]);

  return { blockBuddy };
});
