"use client";

import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { useSealedAuction, type AuctionState } from "@/hooks/useSealedAuction";

function fmtHMS(total: number) {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${h.toString().padStart(2, "0")}:${m
    .toString()
    .padStart(2, "0")}:${ss.toString().padStart(2, "0")}`;
}

type Props = {
  instance?: any;
  signer?: ethers.JsonRpcSigner;
  readonlyProvider?: ethers.ContractRunner;
  chainId?: number | string | bigint;

  /** ✅ thêm 2 props để hiện & khóa theo FHEVM */
  fhevmStatus?: "idle" | "loading" | "ready" | "error";
  fhevmError?: string | null;
};

export default function SealedAuctionDemo(props: Props) {
  const { contractAddress, placeBid, finalize, decryptBest, getState } =
    useSealedAuction(props);

  const [bid, setBid] = useState<number>(0);
  const [msg, setMsg] = useState<string>("");
  const [state, setState] = useState<AuctionState | undefined>(undefined);
  const [loadingState, setLoadingState] = useState<boolean>(true);
  const [stateErr, setStateErr] = useState<string | null>(null);

  // 🔎 FHEVM ready?
  // - Nếu có truyền status: ready khi status === "ready"
  // - Nếu không truyền: coi như ready nếu có instance
  const fheReady =
    props.fhevmStatus !== undefined
      ? props.fhevmStatus === "ready"
      : Boolean(props.instance);
  const fheLabel =
    props.fhevmStatus ?? (props.instance ? "ready" : "not-ready");

  // nạp state ban đầu
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        setLoadingState(true);
        setStateErr(null);
        const s = await getState?.();
        if (!stop) setState(s);
      } catch (e: any) {
        if (!stop) setStateErr(e?.message ?? String(e));
      } finally {
        if (!stop) setLoadingState(false);
      }
    })();
    return () => {
      stop = true;
    };
  }, [getState]);

  // lấy block.timestamp định kỳ
  const [latestTs, setLatestTs] = useState<number | undefined>(undefined);
  useEffect(() => {
    let stop = false;
    const prov = props.readonlyProvider as any;
    const pull = async () => {
      try {
        const blk = await (prov ?? props.signer?.provider)?.getBlock("latest");
        if (!stop && blk?.timestamp) setLatestTs(Number(blk.timestamp));
      } catch {}
    };
    pull();
    const id = setInterval(pull, 2000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [props.readonlyProvider, props.signer]);

  const remainingSec =
    state?.endTime && latestTs !== undefined
      ? Math.max(0, state.endTime - latestTs)
      : undefined;
  const ended = remainingSec === undefined ? undefined : remainingSec <= 0;
  const finalized = Boolean(state?.finalized);

  // ✅ Chỉ cho bid khi FHE ready, chưa finalize và không CHẮC CHẮN hết hạn
  const readyForBid = useMemo(
    () =>
      Boolean(
        fheReady &&
          props.signer &&
          props.chainId &&
          contractAddress &&
          finalized === false &&
          ended !== true
      ),
    [fheReady, props.signer, props.chainId, contractAddress, finalized, ended]
  );

  // ✅ Chỉ finalize khi FHE sẵn sàng + đã hết hạn + chưa finalize
  const canFinalize = useMemo(
    () =>
      Boolean(
        fheReady &&
          props.signer &&
          contractAddress &&
          finalized === false &&
          ended === true
      ),
    [fheReady, props.signer, contractAddress, finalized, ended]
  );

  // ✅ Decrypt chỉ khi FHE ready và đã finalize
  const canDecrypt = useMemo(
    () => Boolean(fheReady && props.signer && contractAddress && finalized),
    [fheReady, props.signer, contractAddress, finalized]
  );

  const doRefresh = async () => {
    try {
      setLoadingState(true);
      setStateErr(null);
      const s = await getState?.();
      setState(s);
    } catch (e: any) {
      setStateErr(e?.message ?? String(e));
    } finally {
      setLoadingState(false);
    }
  };

  return (
    <div className="p-4 space-y-3 rounded-2xl shadow bg-white/60">
      {/* Header trạng thái tổng quát */}
      <div className="text-sm text-gray-700 flex flex-wrap gap-x-4 gap-y-1">
        <span>chainId: {String(props.chainId ?? "unknown")}</span>
        <span>
          signer:{" "}
          {props.signer ? (props.signer as any).address ?? "(connected)" : "(no signer)"}
        </span>
        <span>
          FHEVM:{" "}
          <b className={fheReady ? "text-emerald-700" : "text-amber-700"}>
            {fheLabel}
          </b>
          {props.fhevmError ? ` · err: ${props.fhevmError}` : ""}
        </span>
      </div>

      <div className="text-sm text-gray-500">
        Contract: {contractAddress ?? "(not found)"}
        <div className="text-xs text-gray-600">
          Winner (bestBidder): {state?.bestBidder ?? "(chưa có)"}
        </div>
      </div>

      {/* trạng thái phiên */}
      <div className="text-sm">
        {loadingState ? (
          <span className="text-gray-500">Đang tải trạng thái phiên…</span>
        ) : stateErr ? (
          <span className="text-rose-700">Lỗi state: {stateErr}</span>
        ) : ended === true ? (
          <span className="px-2 py-1 rounded bg-rose-100 text-rose-700">
            Đã hết hạn — hãy Finalize rồi mới Decrypt.
          </span>
        ) : ended === false ? (
          <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-700">
            Còn lại: {fmtHMS(remainingSec ?? 0)}
          </span>
        ) : (
          <span className="text-gray-500">Chưa có dữ liệu thời gian.</span>
        )}
        <button
          className="ml-2 text-xs underline text-gray-600"
          onClick={doRefresh}
        >
          Refresh
        </button>
      </div>

      {/* bid */}
      <div className="flex items-center gap-2">
        <input
          className="border rounded px-3 py-2 w-40"
          type="number"
          value={bid}
          onChange={(e) => setBid(parseFloat(e.target.value || "0"))}
          placeholder="Your bid"
        />
        <button
          className={`px-4 py-2 rounded ${
            readyForBid
              ? "bg-black text-white"
              : "bg-gray-300 text-gray-600 cursor-not-allowed"
          }`}
          disabled={!readyForBid}
          onClick={async () => {
            try {
              setMsg("Encrypting & sending…");
              await placeBid(bid); // có check endTime + validate trong hook
              setMsg("Bid placed!");
              await doRefresh();
            } catch (e: any) {
              setMsg(`Bid failed: ${e?.message ?? e}`);
            }
          }}
        >
          Place Sealed Bid
        </button>
      </div>

      {/* finalize & decrypt */}
      <div className="flex items-center gap-2">
        <button
          className={`px-4 py-2 rounded ${
            canFinalize
              ? "bg-indigo-600 text-white"
              : "bg-gray-300 text-gray-600 cursor-not-allowed"
          }`}
          disabled={!canFinalize}
          onClick={async () => {
            try {
              setMsg("Finalizing…");
              await finalize();
              setMsg("Finalized.");
              await doRefresh();
            } catch (e: any) {
              setMsg(`Finalize failed: ${e?.message ?? e}`);
            }
          }}
        >
          Finalize
        </button>

        <button
          className={`px-4 py-2 rounded ${
            canDecrypt
              ? "bg-emerald-600 text-white"
              : "bg-gray-300 text-gray-600 cursor-not-allowed"
          }`}
          disabled={!canDecrypt}
          onClick={async () => {
            try {
              setMsg("Decrypting…");
              const v = await decryptBest();
              setMsg(`Winning bid: ${v}`);
            } catch (e: any) {
              setMsg(`Decrypt failed: ${e?.message ?? e}`);
            }
          }}
        >
          Decrypt Winner
        </button>
      </div>

      {!fheReady && (
        <div className="text-xs text-amber-700">
          FHEVM chưa sẵn sàng – hãy chờ dòng “FHEVM: ready”, hoặc nhấn Refresh /
          đổi tab MetaMask để SDK cấp khóa công khai.
        </div>
      )}
      <div className="text-sm text-gray-700">{msg}</div>
    </div>
  );
}
