"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/overview", label: "Overview", short: "Ov" },
  { href: "/intelligence", label: "Markets", short: "Mk" },
  { href: "/radar", label: "Radar", short: "Rd" },
  { href: "/create", label: "Create market", short: "Cr" },
  { href: "/intelligence?venue=predict", label: "My markets", short: "My" },
  { href: "/portfolio", label: "Portfolio", short: "Pf" },
  { href: "/ledger", label: "Verdict ledger", short: "Ld" },
] as const;

function isActive(
  pathname: string,
  venue: string | null,
  label: (typeof links)[number]["label"]
): boolean {
  if (label === "Create market")
    return pathname === "/create" || pathname.startsWith("/create/");
  if (label === "Overview") return pathname === "/overview";
  if (label === "Radar") return pathname === "/radar" || pathname.startsWith("/radar/");
  if (label === "Portfolio")
    return pathname === "/portfolio" || pathname.startsWith("/portfolio/");
  if (label === "Verdict ledger")
    return pathname === "/ledger" || pathname.startsWith("/ledger/");
  if (label === "My markets") {
    return (
      (pathname === "/intelligence" && venue === "predict") ||
      pathname.startsWith("/intelligence/predict")
    );
  }
  if (label === "Markets") {
    if (pathname.startsWith("/intelligence/predict")) return false;
    if (pathname === "/intelligence" && venue === "predict") return false;
    return pathname === "/intelligence" || pathname.startsWith("/intelligence/");
  }
  return false;
}

export function TerminalNav({
  onNavigate,
  collapsed,
  className,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const venue = searchParams.get("venue");

  return (
    <nav aria-label="Primary" className={cn("flex flex-col gap-0.5", className)}>
      {links.map((link) => {
        const active = isActive(pathname, venue, link.label);
        return (
          <Link
            key={link.label}
            href={link.href}
            onClick={onNavigate}
            title={link.label}
            className={cn(
              "rounded-md text-sm tracking-tight transition-colors",
              collapsed ? "px-2 py-2 text-center font-mono text-[10px] uppercase" : "px-3 py-2",
              active
                ? "bg-signal/15 font-medium text-signal"
                : "text-muted-foreground hover:bg-muted/40 hover:text-foreground"
            )}
          >
            {collapsed ? link.short : link.label}
          </Link>
        );
      })}
    </nav>
  );
}
