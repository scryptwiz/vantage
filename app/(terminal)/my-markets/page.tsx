import Link from "next/link";
import { MyMarketsClient } from "@/components/create/my-markets-client";

export const metadata = { title: "My markets · Vantage" };

export default function MyMarketsPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">My markets</h1>
            <p className="text-xs text-muted-foreground">
              Markets you created with the connected wallet. Drafts wait here
              until a venue create API is ready; PREDICT publishes go live
              immediately.
            </p>
          </div>
          <Link
            href="/create"
            className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
          >
            Create market →
          </Link>
        </div>
      </div>
      <MyMarketsClient />
    </div>
  );
}
