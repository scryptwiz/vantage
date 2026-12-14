"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { VENUE_NAMES } from "@/components/venues/venue-logo";
import { Input } from "@/components/ui/input";
import type { LiveTerminalVenue } from "@/types/market";

const DEBOUNCE_MS = 450;

function parseLiveVenue(raw: string | null): LiveTerminalVenue {
  return raw === "jupiter" || raw === "predict" || raw === "kash"
    ? raw
    : "polymarket";
}

function intelligenceHref(opts: {
  venue: LiveTerminalVenue;
  q?: string;
  category?: string | null;
}) {
  const params = new URLSearchParams();
  if (opts.venue !== "polymarket") params.set("venue", opts.venue);
  if (opts.q) params.set("q", opts.q);
  if (opts.category && opts.category !== "all") {
    params.set("category", opts.category);
  }
  const qs = params.toString();
  return qs ? `/intelligence?${qs}` : "/intelligence";
}

/**
 * Drives list replacement on /intelligence via ?q=, scoped to the active venue tab.
 * Local input is source of truth while typing; URL updates are debounced
 * so fast keystrokes are never wiped by a stale router sync.
 */
export function MarketSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const onBoard = pathname === "/intelligence";
  const venue = parseLiveVenue(onBoard ? searchParams.get("venue") : null);
  const category = onBoard ? searchParams.get("category") : null;
  const venueLabel = VENUE_NAMES[venue];

  const [query, setQuery] = useState(urlQ);
  const [pending, startTransition] = useTransition();

  const dirtyRef = useRef(false);
  const lastPushedRef = useRef(urlQ.trim());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Mirror URL → input only for external navigation (back, Clear, category).
  useEffect(() => {
    const next = urlQ;
    if (dirtyRef.current) {
      // Still typing — ignore URL echo until our debounce catches up
      if (next.trim() === lastPushedRef.current) {
        dirtyRef.current = false;
      }
      return;
    }
    setQuery(next);
    lastPushedRef.current = next.trim();
  }, [urlQ]);

  function pushQuery(trimmed: string) {
    lastPushedRef.current = trimmed;
    dirtyRef.current = false;

    if (trimmed.length >= 1) {
      startTransition(() => {
        router.push(
          intelligenceHref({ venue, q: trimmed }),
          { scroll: false }
        );
      });
      return;
    }

    if (onBoard && (searchParams.get("q") ?? "").trim()) {
      startTransition(() => {
        router.replace(
          intelligenceHref({ venue, category }),
          { scroll: false }
        );
      });
    }
  }

  function schedulePush(value: string) {
    if (debounceRef.current != null) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      const trimmed = value.trim();
      const current = onBoard ? (searchParams.get("q") ?? "").trim() : "";
      // From other pages, only navigate once there is a query.
      if (!onBoard && !trimmed) return;
      if (onBoard && trimmed === current) {
        dirtyRef.current = false;
        lastPushedRef.current = trimmed;
        return;
      }
      pushQuery(trimmed);
    }, DEBOUNCE_MS);
  }

  useEffect(() => {
    return () => {
      if (debounceRef.current != null) clearTimeout(debounceRef.current);
    };
  }, []);

  function clear() {
    if (debounceRef.current != null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    dirtyRef.current = false;
    lastPushedRef.current = "";
    setQuery("");
    startTransition(() => {
      router.push(intelligenceHref({ venue, category }), { scroll: false });
    });
  }

  return (
    <div className="relative flex items-center gap-1">
      <Input
        type="search"
        placeholder={`Search ${venueLabel}`}
        aria-label={`Search ${venueLabel} markets`}
        value={query}
        onChange={(e) => {
          const value = e.target.value;
          dirtyRef.current = true;
          setQuery(value);
          schedulePush(value);
        }}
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
