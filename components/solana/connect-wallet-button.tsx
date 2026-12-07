"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

function short(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function ConnectWalletButton({ className }: { className?: string }) {
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const base =
    "h-8 shrink-0 border border-signal/50 px-2.5 font-mono text-[11px] uppercase tracking-wide text-signal transition-colors hover:bg-signal/10";

  if (!mounted) {
    return (
      <button type="button" className={cn(base, className)} disabled>
        Connect wallet
      </button>
    );
  }

  if (publicKey) {
    return (
      <button
        type="button"
        onClick={() => void disconnect()}
        title="Disconnect"
        className={cn(base, "flex items-center gap-1.5", className)}
      >
        <span className="size-1.5 rounded-full bg-up" aria-hidden />
        {short(publicKey.toBase58())}
        <span className="text-muted-foreground">devnet</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setVisible(true)}
      className={cn(base, className)}
      disabled={connecting}
    >
      {connecting ? "Connecting…" : "Connect wallet"}
    </button>
  );
}
