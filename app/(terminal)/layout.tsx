import { Suspense } from "react";
import { AppHeader } from "@/components/shell/app-header";
import { SectorRail } from "@/components/shell/sector-rail";
import { getNav, getTape } from "@/lib/data";

export default function TerminalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nav = getNav();
  const tape = getTape();

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader tape={tape} />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row md:items-stretch">
        <aside className="flex min-h-0 shrink-0 flex-col border-b border-sidebar-border bg-sidebar md:h-full md:w-44 md:self-stretch md:border-r md:border-b-0">
          <Suspense fallback={<div className="h-10 md:flex-1" />}>
            <SectorRail sectors={nav.sectors} />
          </Suspense>
        </aside>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto scrollbar-none bg-background">
          <div className="min-h-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
