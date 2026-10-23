import Link from "next/link";
import { Input } from "@/components/ui/input";
import { TapeStrip } from "@/components/shell/tape-strip";
import { TerminalNav } from "@/components/shell/terminal-nav";
import type { TapeItem } from "@/types/market";

export function AppHeader({ tape }: { tape: TapeItem[] }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur-sm">
      <div className="flex h-12 items-center gap-3 px-3 md:px-4">
        <Link
          href="/intelligence"
          className="shrink-0 text-lg font-semibold tracking-tight text-signal"
        >
          Vantage
        </Link>

        <TerminalNav />

        <TapeStrip items={tape} />

        <div className="ml-auto flex items-center gap-3">
          <Input
            type="search"
            placeholder="Search markets"
            aria-label="Search markets"
            className="h-8 w-36 border-border bg-muted/40 text-xs md:w-52"
            readOnly
          />
          <div className="hidden items-center gap-2 font-mono text-[11px] text-muted-foreground sm:flex">
            <span
              className="size-1.5 animate-pulse rounded-full bg-up shadow-[0_0_8px_var(--up)]"
              aria-hidden
            />
            <span className="text-up">LIVE</span>
          </div>
        </div>
      </div>
    </header>
  );
}
