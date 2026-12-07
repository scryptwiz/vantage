import { AppHeader } from "@/components/shell/app-header";
import { Sidebar } from "@/components/shell/sidebar";
import { SolanaWalletProvider } from "@/components/solana/wallet-provider";
import { getTape } from "@/lib/data";

export default function TerminalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tape = getTape();

  return (
    <SolanaWalletProvider>
      <div className="flex h-dvh overflow-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <AppHeader tape={tape} />
          <main className="min-h-0 flex-1 overflow-auto scrollbar-none bg-background">
            <div className="min-h-full">{children}</div>
          </main>
        </div>
      </div>
    </SolanaWalletProvider>
  );
}
