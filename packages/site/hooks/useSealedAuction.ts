"use client";

import { useCallback, useMemo } from "react";
import { ethers } from "ethers";
import { FHESealedAuctionABI } from "@/abi/FHESealedAuctionABI";
import { FHESealedAuctionAddresses } from "@/abi/FHESealedAuctionAddresses";

export type AuctionState = {
  seller: string;
  endTime: number;
  finalized: boolean;
  bestBidder: string;
  hasBid: boolean;
};

type Params = {
  instance?: any;                       // from useFhevm()
  signer?: ethers.JsonRpcSigner;        // MetaMask signer
  readonlyProvider?: ethers.ContractRunner; // optional
  chainId?: number | string | bigint;   // 11155111 for Sepolia
};

export function useSealedAuction({
  instance,
  signer,
  readonlyProvider,
  chainId,
}: Params) {
  // Ưu tiên địa chỉ ép qua ENV (đảm bảo đúng contract sau deploy)
  const envAddr =
    (process.env.NEXT_PUBLIC_FHE_AUCTION_ADDRESS as `0x${string}` | undefined) ??
    undefined;

  const contractAddress = useMemo(() => {
    if (envAddr) return envAddr;
    if (!chainId) return undefined;
    const entry =
      FHESealedAuctionAddresses[
        String(chainId) as keyof typeof FHESealedAuctionAddresses
      ];
    if (!entry || entry.address === ethers.ZeroAddress) return undefined;
    return entry.address as `0x${string}`;
  }, [chainId, envAddr]);

  // Provider: TẬP TRUNG dùng provider của ví (tránh CORS & khác biệt hành vi)
  const readProvider: ethers.Provider | undefined = useMemo(() => {
    return (
      (signer?.provider as unknown as ethers.Provider) ||
      ((readonlyProvider as any)?.provider as ethers.Provider) ||
      (readonlyProvider as unknown as ethers.Provider) ||
      undefined
    );
  }, [signer, readonlyProvider]);

  const contractR = useMemo(() => {
    if (!contractAddress || !readProvider) return undefined;
    return new ethers.Contract(
      contractAddress,
      FHESealedAuctionABI.abi,
      readProvider
    );
  }, [contractAddress, readProvider]);

  const contractW = useMemo(() => {
    if (!contractAddress || !signer) return undefined;
    return new ethers.Contract(
      contractAddress,
      FHESealedAuctionABI.abi,
      signer
    );
  }, [contractAddress, signer]);

  // -------- helpers: lấy handle/proof nguyên vẹn (đừng pad/truncate) --------
  function extractHandle(h0: any): `0x${string}` {
    if (typeof h0 === "string") {
      if (!/^0x[0-9a-fA-F]{64}$/.test(h0))
        throw new Error("Encrypted handle malformed (expected bytes32 string)");
      return h0 as `0x${string}`;
    }
    if (h0 && typeof h0 === "object" && typeof (h0 as any).handle === "string") {
      const s = (h0 as any).handle as string;
      if (!/^0x[0-9a-fA-F]{64}$/.test(s))
        throw new Error("Encrypted handle malformed (expected bytes32 string)");
      return s as `0x${string}`;
    }
    if (h0 instanceof Uint8Array) {
      if (h0.length !== 32)
        throw new Error("Encrypted handle must be exactly 32 bytes");
      return ethers.hexlify(h0) as `0x${string}`;
    }
    throw new Error("Encrypted handle malformed (unknown shape)");
  }

  function toHexPreserve(val: any): `0x${string}` {
    if (typeof val === "string") {
      return (val.startsWith("0x") ? val : ("0x" + val)) as `0x${string}`;
    }
    return ethers.hexlify(val as any) as `0x${string}`;
  }

  // ---------------- reads ----------------
  const getState = useCallback(async (): Promise<AuctionState> => {
    if (!contractAddress) throw new Error("Missing contract address");
    if (!readProvider) throw new Error("No provider (connect MetaMask)");

    const c = new ethers.Contract(
      contractAddress,
      FHESealedAuctionABI.abi,
      readProvider
    );

    try {
      const s = await c.getState();
      return {
        seller: s[0],
        endTime: Number(s[1]),
        finalized: Boolean(s[2]),
        bestBidder: s[3],
        hasBid: Boolean(s[4]),
      };
    } catch {
      // Fallback decode để bắt case ABI/địa chỉ lệch
      const minimal = new ethers.Interface([
        "function getState() view returns (address,uint64,bool,address,bool)",
      ]);
      const raw = await (readProvider as any).call({
        to: contractAddress,
        data: minimal.encodeFunctionData("getState", []),
      });
      if (!raw || raw === "0x") {
        throw new Error(
          "eth_call trả 0x (ABI/địa chỉ không khớp). Hãy `npm run genabi` sau deploy & reload."
        );
      }
      const [seller, endTime, finalized, bestBidder, hasBid] =
        minimal.decodeFunctionResult("getState", raw);
      return {
        seller,
        endTime: Number(endTime),
        finalized: Boolean(finalized),
        bestBidder,
        hasBid: Boolean(hasBid),
      };
    }
  }, [contractAddress, readProvider]);

  // ---------------- writes ----------------
  const placeBid = useCallback(
    async (price: number) => {
      if (!instance || !signer || !contractW || !contractAddress) {
        throw new Error("not ready (instance/signer/contract/address)");
      }

      // block time & endTime
      const blk = await (signer.provider as any).getBlock("latest");
      const st = await getState();
      if (blk?.timestamp >= Number(st.endTime)) {
        throw new Error("Auction already ended on-chain");
      }

      const v = Math.floor(Number(price));
      if (!Number.isFinite(v) || v <= 0) {
        throw new Error("Bid must be a positive integer");
      }

      // ensure ABI có placeBid
      try {
        contractW.interface.getFunction("placeBid");
      } catch {
        throw new Error("ABI thiếu placeBid(). Hãy `npm run genabi`.");
      }

      // Mã hoá input (KHÔNG động chạm bytes)
      const from = await signer.getAddress();
      const input = instance.createEncryptedInput(contractAddress, from);
      input.add32(v);
      const enc = await input.encrypt();

      const handle = extractHandle(enc?.handles?.[0]);
      const proofHex = toHexPreserve(enc?.inputProof);

      // Gửi thẳng tx với gasLimit rộng (như bản “ký được” trước đây)
      const tx = await contractW.placeBid(handle, proofHex, {
        gasLimit: 800_000,
      });
      await tx.wait();
    },
    [instance, signer, contractW, contractAddress, getState]
  );

  const finalize = useCallback(async () => {
    if (!contractW) throw new Error("contract not ready");
    const tx = await contractW.finalize({ gasLimit: 300_000 });
    await tx.wait();
  }, [contractW]);

  const decryptBest = useCallback(async (): Promise<number> => {
    if (!instance || !contractAddress) throw new Error("not ready");
    if (!readProvider) throw new Error("No provider (connect MetaMask)");
    const c = new ethers.Contract(
      contractAddress,
      FHESealedAuctionABI.abi,
      readProvider
    );
    const enc = await c.getBestBidHandle(); // euint32-like object
    const val = await instance.userDecrypt(enc);
    return Number(val);
  }, [instance, contractAddress, readProvider]);

  return {
    contractAddress,
    getState,
    placeBid,
    finalize,
    decryptBest,
  };
}
