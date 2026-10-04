import Link from "next/link";
import { Input } from "@/components/ui/input";
import { TapeStrip } from "@/components/shell/tape-strip";
import { TerminalNav } from "@/components/shell/terminal-nav";
import type { TapeItem } from "@/types/market";

export function AppHeader({ tape }: { tape: TapeItem[] }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="flex h-12 items-center gap-3 px-3 md:px-4">
        <Link
          href="/intelligence"
          className="shrink-0 text-lg font-semibold tracking-tight text-foreground"
        >
          Vantage
        </Link>

        <TerminalNav />

        <TapeStrip items={tape} />

        <div className="ml-auto flex items-center gap-3">
          <Input
            type="search"
            placeholder="Search events"
            aria-label="Search events"
            className="h-8 w-36 border-border bg-transparent text-xs md:w-52"
            readOnly
          />
          <div className="hidden items-center gap-2 font-mono text-[11px] text-muted-foreground sm:flex">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden />
            <span>LIVE</span>
            <span className="text-border">|</span>
            <span>MOCK</span>
          </div>
        </div>
      </div>
    </header>
  );
}
