"use client";

import { useEffect, useState } from "react";
import { ethers } from "ethers";
import SealedAuctionDemo from "@/components/SealedAuctionDemo";
import { useFhevm } from "@/fhevm/useFhevm";

// Chọn đúng MetaMask nếu có nhiều ví (EIP-6963)
function getInjectedMetaMask(): any | undefined {
  const eth: any = (globalThis as any).ethereum;
  if (!eth) return undefined;
  if (eth.providers?.length) {
    const mm = eth.providers.find((p: any) => p.isMetaMask);
    return mm ?? eth.providers[0];
  }
  return eth.isMetaMask ? eth : eth;
}

function normChainId(x: any): number | undefined {
  if (typeof x === "bigint") return Number(x);
  if (typeof x === "number") return x;
  if (typeof x === "string") return x.startsWith("0x") ? parseInt(x, 16) : parseInt(x, 10);
  return undefined;
}

export default function Page() {
  // injected EIP-1193 provider (window.ethereum)
  const [injected, setInjected] = useState<any>();
  // ethers BrowserProvider / signer để dùng with ethers.js
  const [runner, setRunner] = useState<ethers.ContractRunner | undefined>();
  const [signer, setSigner] = useState<ethers.JsonRpcSigner | undefined>();
  const [chainId, setChainId] = useState<number | undefined>();

  useEffect(() => {
    const eth = getInjectedMetaMask();
    if (!eth) return;

    setInjected(eth);

    let mounted = true;
    let browserProvider: ethers.BrowserProvider;

    const setup = async () => {
      // đảm bảo đã connect tài khoản
      try { await eth.request?.({ method: "eth_requestAccounts" }); } catch {}

      // dùng BrowserProvider cho ethers
      browserProvider = new ethers.BrowserProvider(eth);
      const net = await browserProvider.getNetwork();
      const cid = normChainId(net.chainId);
      const s = await browserProvider.getSigner();

      if (!mounted) return;
      setRunner(browserProvider);
      setSigner(s);
      setChainId(cid);

      // lắng nghe thay đổi chain / account
      eth.on?.("chainChanged", (cidHex: string) => setChainId(normChainId(cidHex)));
      eth.on?.("accountsChanged", async () => {
        const s2 = await browserProvider.getSigner().catch(() => undefined);
        if (mounted) setSigner(s2);
      });
    };

    setup();

    return () => {
      mounted = false;
      eth.removeAllListeners?.("chainChanged");
      eth.removeAllListeners?.("accountsChanged");
    };
  }, []);

  // ✅ TRUYỀN injected provider (EIP-1193) vào useFhevm
  const { instance, status, error } = useFhevm({
    provider: injected,          // <-- phải là window.ethereum / EIP-1193
    chainId: chainId,
    enabled: Boolean(injected && chainId),
    // initialMockChains: ["hardhat"], // bật khi chạy dev:mock (31337)
  });

  return (
    <main className="max-w-xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-semibold">FHE Sealed Auction (MVP)</h1>
      <div className="text-sm text-gray-600">
        chainId: {chainId ?? "(detecting...)"} · signer: {signer?.address ?? "(not connected)"} ·
        FHEVM: {status ?? "(starting...)"} {error ? `· err: ${String(error)}` : ""}
      </div>

      <SealedAuctionDemo
        instance={instance}
        signer={signer}
        readonlyProvider={runner}
        chainId={chainId}
      />

      {status !== "ready" && (
        <div className="text-xs text-amber-700">
          FHEVM chưa sẵn sàng – đợi trạng thái “ready” rồi đặt bid.
        </div>
      )}
    </main>
  );
}
