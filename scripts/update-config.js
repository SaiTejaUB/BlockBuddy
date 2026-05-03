// after deploy, grab the new contract addr and write it for the frontend
//
// local:   npm run update-config
// sepolia: npm run update-config:sepolia

const fs = require("fs");
const path = require("path");

// default is local hardhat, pass 11155111 for sepolia
const chainId = process.argv[2] || "31337";
const isLocal = chainId === "31337";

const deploymentsFile = path.join(__dirname, "..", "ignition", "deployments", `chain-${chainId}`, "deployed_addresses.json");

if (!fs.existsSync(deploymentsFile)) {
  if (isLocal) {
    console.error("\nNo local deployment found. Did you run npm run deploy:local first?");
    console.error("  terminal 1: npm run node");
    console.error("  terminal 2: npm run deploy:local\n");
  } else {
    console.error("\nNo Sepolia deployment found. Did you run npm run deploy:sepolia first?");
  }
  process.exit(1);
}

const addresses = JSON.parse(fs.readFileSync(deploymentsFile, "utf8"));
const contractAddress = addresses["BlockBuddyDeploy#BlockBuddy"];

if (!contractAddress) {
  console.error("Couldn't find BlockBuddy address in the deployment file.");
  process.exit(1);
}

// tiny generated file so app.js can find the contract
const output = `// made by scripts/update-config.js, dont edit this one by hand
// rerun update-config after deploy if the addr changes
window.CONTRACT_ADDRESS = "${contractAddress}";
`;

fs.writeFileSync(path.join(__dirname, "..", "src", "config.js"), output);

console.log("\ndone! src/config.js updated");
console.log("  address: " + contractAddress + "\n");
