import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

// reads .env file and loads it into process.env
// needed so SEPOLIA_RPC_URL and PRIVATE_KEY are available below
dotenv.config();

const config: HardhatUserConfig = {
  solidity: "0.8.20",
  networks: {
    // local hardhat network - runs on your machine, no real money
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    // sepolia is a public testnet - still fake money but it's on a real network
    // needs SEPOLIA_RPC_URL and PRIVATE_KEY set in your .env file
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
      chainId: 11155111,
    },
  },
};

export default config;
