"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Menu, X } from "lucide-react";
import { TerminalNav } from "@/components/shell/terminal-nav";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "vantage:sidebar-collapsed";

function SidebarBody({
  onNavigate,
  collapsed,
  onToggle,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
}) {
  return (
    <>
      <div className={cn("pt-5 pb-4", collapsed ? "px-1" : "px-4")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/overview"
              onClick={onNavigate}
              className="text-sm font-semibold tracking-tight text-signal"
              title="Vantage"
            >
              V
            </Link>
            {onToggle ? (
              <button
                type="button"
                onClick={onToggle}
                className="hidden size-7 items-center justify-center text-muted-foreground hover:text-foreground md:inline-flex"
                aria-label="Expand sidebar"
                title="Expand"
              >
                <ChevronRight className="size-4" />
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <Link
                href="/overview"
                onClick={onNavigate}
                className="text-lg font-semibold tracking-tight text-signal"
              >
                Vantage
              </Link>
              {onToggle ? (
                <button
                  type="button"
                  onClick={onToggle}
                  className="hidden size-7 items-center justify-center text-muted-foreground hover:text-foreground md:inline-flex"
                  aria-label="Collapse sidebar"
                  title="Collapse"
                >
                  <ChevronLeft className="size-4" />
                </button>
              ) : null}
            </div>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Workspace
            </p>
          </>
        )}
      </div>
      <div className={cn("min-h-0 flex-1 overflow-y-auto pb-4", collapsed ? "px-1" : "px-2")}>
        <Suspense
          fallback={
            <div className="space-y-1 px-1" aria-hidden>
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-9 animate-pulse rounded-md bg-muted/30" />
              ))}
            </div>
          }
        >
          <TerminalNav onNavigate={onNavigate} collapsed={collapsed} />
        </Suspense>
      </div>
      {!collapsed ? (
        <p className="border-t border-border px-4 py-3 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          Solana workspace
        </p>
      ) : (
        <div className="border-t border-border py-2" />
      )}
    </>
  );
}

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // ignore
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [collapsed, ready]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <>
      {/* Desktop */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-border bg-card/40 transition-[width] duration-200 md:flex",
          collapsed ? "w-14" : "w-56"
        )}
      >
        <SidebarBody collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} />
      </aside>

      {/* Mobile open */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed top-2.5 left-2 z-40 flex size-8 items-center justify-center border border-border bg-card text-foreground md:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      {/* Mobile drawer */}
      <div
        className={cn(
          "fixed inset-0 z-50 md:hidden",
          mobileOpen ? "pointer-events-auto" : "pointer-events-none"
        )}
      >
        <button
          type="button"
          aria-label="Close navigation"
          className={cn(
            "absolute inset-0 bg-black/60 transition-opacity",
            mobileOpen ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={cn(
            "absolute inset-y-0 left-0 flex w-64 max-w-[85vw] flex-col border-r border-border bg-card transition-transform",
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute top-3 right-3 flex size-8 items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
          <SidebarBody onNavigate={() => setMobileOpen(false)} />
        </aside>
      </div>
    </>
  );
}
