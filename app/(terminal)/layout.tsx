import { Suspense } from "react";
import { AppHeader } from "@/components/shell/app-header";
import { ConditionalSectorRail } from "@/components/shell/conditional-sector-rail";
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
        <Suspense fallback={null}>
          <ConditionalSectorRail sectors={nav.sectors} />
        </Suspense>
        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto scrollbar-none bg-background">
          <div className="min-h-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
