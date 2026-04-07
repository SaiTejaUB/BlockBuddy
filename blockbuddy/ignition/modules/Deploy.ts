import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// this is the deploy script - hardhat ignition reads it and deploys things in order
// you have to deploy YodaToken first because BlockBuddy needs its address in the constructor
export default buildModule("BlockBuddyDeploy", (m) => {

  // 1 million tokens to start - seems like a lot but each token has 18 decimals
  // so it's actually 1,000,000 * 10^18 under the hood
  const yoda = m.contract("YodaToken", [1_000_000]);

  // pass the yoda contract as an argument so BlockBuddy knows which token to use
  const blockBuddy = m.contract("BlockBuddy", [yoda]);

  return { yoda, blockBuddy };
});
