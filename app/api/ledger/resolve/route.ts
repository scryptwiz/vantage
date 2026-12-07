import { assertCronAuthorized } from "@/lib/cron-auth";
import { resolveLedger } from "@/lib/ledger-resolve";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Hourly: settle verdicts and PREDICT mirrors whose Polymarket market resolved. */
export async function POST(request: Request) {
  const denied = assertCronAuthorized(request);
  if (denied) return denied;
  try {
    const summary = await resolveLedger();
    return Response.json({ ok: true, ...summary });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Resolve failed";
    return Response.json({ ok: false, error }, { status: 500 });
  }
}
