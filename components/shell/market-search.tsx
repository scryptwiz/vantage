"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type SearchHit = {
  condition_id: string;
  event_slug: string | null;
  event_title: string;
  market_label: string;
  yes_price: number | null;
  href: string;
};

function pct(price: number | null): string {
  if (price === null || Number.isNaN(price)) return "—";
  return `${Math.round(price * 100)}¢`;
}

export function MarketSearch() {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/markets/search?q=${encodeURIComponent(q)}&limit=8`
        );
        const data = (await res.json()) as {
          ok?: boolean;
          results?: SearchHit[];
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.ok) {
          setResults([]);
          setError("Search failed");
          return;
        }
        setResults(Array.isArray(data.results) ? data.results : []);
        setActive(0);
        setOpen(true);
      } catch {
        if (!cancelled) {
          setResults([]);
          setError("Search failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const go = useCallback(
    (hit: SearchHit) => {
      setOpen(false);
      setQuery("");
      setResults([]);
      startTransition(() => {
        router.push(hit.href);
      });
    },
    [router]
  );

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter") && results.length) {
      setOpen(true);
      return;
    }
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = results[active];
      if (hit) go(hit);
    }
  }

  const showPanel = open && query.trim().length >= 2;

  return (
    <div ref={rootRef} className="relative">
      <Input
        type="search"
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showPanel && results[active]
            ? `${listId}-opt-${active}`
            : undefined
        }
        placeholder="Search markets"
        aria-label="Search markets"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (query.trim().length >= 2) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        autoComplete="off"
        className="h-8 w-36 border-border bg-muted/40 text-xs md:w-52"
      />

      {showPanel ? (
        <div
          id={listId}
          role="listbox"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(100vw-1.5rem,22rem)] overflow-hidden border border-border bg-card shadow-lg"
        >
          {loading || pending ? (
            <p className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">
              Searching…
            </p>
          ) : error ? (
            <p className="px-3 py-2.5 font-mono text-[11px] text-down">
              {error}
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">
              No active markets for “{query.trim()}”
            </p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {results.map((hit, i) => {
                const multiLabel =
                  hit.market_label !== hit.event_title
                    ? hit.market_label
                    : null;
                return (
                  <li key={`${hit.condition_id}-${i}`} role="option">
                    <Link
                      id={`${listId}-opt-${i}`}
                      href={hit.href}
                      aria-selected={i === active}
                      className={cn(
                        "block px-3 py-2 transition-colors",
                        i === active ? "bg-muted" : "hover:bg-muted/60"
                      )}
                      onMouseEnter={() => setActive(i)}
                      onClick={(e) => {
                        e.preventDefault();
                        go(hit);
                      }}
                    >
                      <p className="truncate text-sm font-medium tracking-tight">
                        {hit.event_title}
                      </p>
                      {multiLabel ? (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                          {multiLabel}
                        </p>
                      ) : null}
                      <p className="mt-0.5 font-mono text-[10px] tabular-nums text-up">
                        Yes {pct(hit.yes_price)}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
