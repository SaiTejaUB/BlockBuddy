import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

// local deploy script
// makes a fake yoda first, then points blockbuddy at it
export default buildModule("BlockBuddyDeploy", (m) => {

  // big test supply for local messing around
  const yoda = m.contract("YodaToken", [1_000_000]);

  // blockbuddy needs the token addr in the constructor
  const blockBuddy = m.contract("BlockBuddy", [yoda]);

  return { yoda, blockBuddy };
});
