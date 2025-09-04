import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

/**
 * Thêm tên contract bạn muốn generate vào đây.
 * Ví dụ: "FHECounter", "FHESealedAuction", ...
 */
const CONTRACTS = ["FHECounter", "FHESealedAuction"];

// <root>/packages/fhevm-hardhat-template
const rel = "../fhevm-hardhat-template";
// <root>/packages/site/abi
const outdir = path.resolve("./abi");

if (!fs.existsSync(outdir)) fs.mkdirSync(outdir);

const dir = path.resolve(rel);
const dirname = path.basename(dir);

const line = "\n===================================================================\n";

if (!fs.existsSync(dir)) {
  console.error(`${line}Unable to locate ${rel}. Expecting <root>/packages/${dirname}${line}`);
  process.exit(1);
}

if (!fs.existsSync(outdir)) {
  console.error(`${line}Unable to locate ${outdir}.${line}`);
  process.exit(1);
}

const deploymentsDir = path.join(dir, "deployments");

function deployOnHardhatNode() {
  if (process.platform === "win32") return; // Not supported on Windows
  try {
    execSync(`./deploy-hardhat-node.sh`, { cwd: path.resolve("./scripts"), stdio: "inherit" });
  } catch (e) {
    console.error(`${line}Script execution failed: ${e}${line}`);
    process.exit(1);
  }
}

function readDeployment(chainName, chainId, contractName, optional) {
  const chainDeploymentDir = path.join(deploymentsDir, chainName);

  if (!fs.existsSync(chainDeploymentDir) && chainId === 31337) {
    // Try to auto-deploy the contract on hardhat node!
    deployOnHardhatNode();
  }

  if (!fs.existsSync(chainDeploymentDir)) {
    console.error(
      `${line}Unable to locate '${chainDeploymentDir}' directory.\n\n1. Goto '${dirname}' directory\n2. Run 'npx hardhat deploy --network ${chainName}'.${line}`
    );
    if (!optional) process.exit(1);
    return undefined;
  }

  const full = path.join(chainDeploymentDir, `${contractName}.json`);
  if (!fs.existsSync(full)) {
    if (!optional) {
      console.error(`${line}Missing deployment file: ${full}${line}`);
      process.exit(1);
    }
    return undefined;
  }

  const obj = JSON.parse(fs.readFileSync(full, "utf-8"));
  obj.chainId = chainId;
  return obj;
}

function generateFor(contractName) {
  // Localhost is required
  const deployLocalhost = readDeployment("localhost", 31337, contractName, false);
  // Sepolia optional → nếu không có, gán zero address nhưng vẫn dùng ABI từ localhost
  let deploySepolia = readDeployment("sepolia", 11155111, contractName, true);
  if (!deploySepolia) {
    deploySepolia = { abi: deployLocalhost.abi, address: "0x0000000000000000000000000000000000000000" };
  }

// Ưu tiên ABI của Sepolia nếu có; fallback sang localhost
const combinedAbi = (deploySepolia && deploySepolia.abi) ? deploySepolia.abi : deployLocalhost.abi;


const tsCode = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${contractName}ABI = ${JSON.stringify({ abi: combinedAbi }, null, 2)} as const;
`;

  const tsAddresses = `
/*
  This file is auto-generated.
  Command: 'npm run genabi'
*/
export const ${contractName}Addresses = { 
  "11155111": { address: "${deploySepolia.address}", chainId: 11155111, chainName: "sepolia" },
  "31337": { address: "${deployLocalhost.address}", chainId: 31337, chainName: "hardhat" },
};
`;

  fs.writeFileSync(path.join(outdir, `${contractName}ABI.ts`), tsCode, "utf-8");
  fs.writeFileSync(path.join(outdir, `${contractName}Addresses.ts`), tsAddresses, "utf-8");

  console.log(`Generated ${path.join(outdir, `${contractName}ABI.ts`)}`);
  console.log(`Generated ${path.join(outdir, `${contractName}Addresses.ts`)}`);
}

// === RUN for all contracts ===
for (const name of CONTRACTS) {
  generateFor(name);
}
