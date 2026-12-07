"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/intelligence", label: "Markets", match: "/intelligence" },
  { href: "/radar", label: "Radar", match: "/radar" },
  { href: "/ledger", label: "Ledger", match: "/ledger" },
  { href: "/portfolio", label: "Portfolio", match: "/portfolio" },
] as const;

export function TerminalNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {links.map((link) => {
        const active =
          pathname === link.match || pathname.startsWith(`${link.match}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "px-2.5 py-1 text-xs font-medium tracking-tight transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {link.label}
            {active ? (
              <span className="mt-0.5 block h-px bg-signal" aria-hidden />
            ) : (
              <span className="mt-0.5 block h-px bg-transparent" aria-hidden />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
