# Troubleshooting FHECounter Deployment Issues

## Error: "FHECounter.sol Contract Not Deployed on chainId=1 or Deployment Address Missing"

This error occurs when the application tries to connect to a network where the `FHECounter.sol` contract hasn't been deployed.

## Current Deployments

The `FHECounter.sol` contract is currently deployed on:

| Network | Chain ID | Chain Name | Status |
|---------|----------|------------|---------|
| Ethereum Mainnet | 1 | mainnet | ❌ Not deployed (placeholder) |
| Sepolia Testnet | 11155111 | sepolia | ✅ Deployed |
| Hardhat Local | 31337 | hardhat | ✅ Deployed |

## Solutions

### Option 1: Switch to a Supported Network (Recommended for Development)

**Switch to Sepolia Testnet:**
1. Open MetaMask
2. Click on the network dropdown
3. Select "Sepolia Testnet" or add it manually:
   - Network Name: `Sepolia Testnet`
   - RPC URL: `https://sepolia.infura.io/v3/YOUR_INFURA_API_KEY`
   - Chain ID: `11155111`
   - Currency Symbol: `ETH`
   - Block Explorer: `https://sepolia.etherscan.io`

**Switch to Hardhat Local Network:**
1. Start a local Hardhat node: `npx hardhat node`
2. In MetaMask, add network:
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency Symbol: `ETH`

### Option 2: Deploy to Mainnet (For Production)

If you need to use this on Ethereum mainnet:

1. Set up your environment variables:
   ```bash
   npx hardhat vars setup
   ```

2. Deploy to mainnet:
   ```bash
   npx hardhat deploy --network mainnet
   ```

3. Regenerate ABI files:
   ```bash
   npm run genabi
   ```

### Option 3: Deploy to a Different Network

To deploy to any other network:

1. Add the network to `hardhat.config.ts`
2. Deploy: `npx hardhat deploy --network your-network-name`
3. Regenerate ABI: `npm run genabi`

## Regenerating ABI Files

After any deployment changes, regenerate the ABI files:

```bash
cd packages/site
npm run genabi
```

This will update:
- `packages/site/abi/FHECounterABI.ts`
- `packages/site/abi/FHECounterAddresses.ts`

## Development Workflow

1. **Local Development**: Use Hardhat local network (chainId=31337)
2. **Testing**: Use Sepolia testnet (chainId=11155111)
3. **Production**: Deploy to mainnet or your preferred network

## Common Issues

- **Zero Address**: If you see `0x0000000000000000000000000000000000000000`, the contract isn't deployed on that network
- **Missing ABI**: Run `npm run genabi` to regenerate ABI files
- **Network Mismatch**: Ensure your wallet is connected to a supported network

## Getting Help

- Check the deployment files in `packages/fhevm-hardhat-template/deployments/`
- Verify network configuration in `packages/fhevm-hardhat-template/hardhat.config.ts`
- Run `npm run genabi` to see current deployment status
