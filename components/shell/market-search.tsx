"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";

/**
 * Drives list replacement on /intelligence via ?q= — no dropdown.
 * Debounced URL updates; clear restores the category feed.
 */
export function MarketSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQ);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setQuery(urlQ);
  }, [urlQ]);

  useEffect(() => {
    if (!pathname.startsWith("/intelligence")) return;

    const trimmed = query.trim();
    const onBoard = pathname === "/intelligence";
    const current = onBoard ? (searchParams.get("q") ?? "").trim() : "";
    if (onBoard && trimmed === current) return;

    const timer = window.setTimeout(() => {
      if (trimmed.length >= 1) {
        startTransition(() => {
          router.push(`/intelligence?q=${encodeURIComponent(trimmed)}`, {
            scroll: false,
          });
        });
        return;
      }
      // Cleared while on board — restore default feed
      if (onBoard && current) {
        startTransition(() => {
          router.replace("/intelligence", { scroll: false });
        });
      }
    }, 320);

    return () => window.clearTimeout(timer);
  }, [query, pathname, router, searchParams]);

  function clear() {
    setQuery("");
    if (pathname !== "/intelligence") {
      startTransition(() => {
        router.push("/intelligence");
      });
      return;
    }
    const next = new URLSearchParams(searchParams.toString());
    next.delete("q");
    const qs = next.toString();
    startTransition(() => {
      router.replace(qs ? `/intelligence?${qs}` : "/intelligence", {
        scroll: false,
      });
    });
  }

  return (
    <div className="relative flex items-center gap-1">
      <Input
        type="search"
        placeholder="Search Polymarket"
        aria-label="Search Polymarket markets"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && query) {
            e.preventDefault();
            clear();
          }
        }}
        autoComplete="off"
        className="h-8 w-40 border-border bg-muted/40 text-xs md:w-56"
      />
      {query.trim() || pending ? (
        <button
          type="button"
          onClick={clear}
          className="shrink-0 px-1.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground transition-colors hover:text-signal"
          aria-label="Clear search"
        >
          Clear
        </button>
      ) : null}
    </div>
  );
}
