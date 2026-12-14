import { loadVenueMarkets } from "@/lib/venues";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const venue = new URL(request.url).searchParams.get("venue");
  try {
    const all = await loadVenueMarkets();
    const markets =
      venue === "polymarket" ||
      venue === "jupiter" ||
      venue === "predict" ||
      venue === "kash"
        ? all[venue]
        : [...all.polymarket, ...all.jupiter, ...all.predict, ...all.kash];
    return Response.json(
      { ok: true, markets },
      { headers: { "Cache-Control": "s-maxage=30, stale-while-revalidate=120" } }
    );
  } catch (error) {
    console.error("[venues/markets]", error);
    return Response.json({ ok: false, error: "Failed to load venues" }, { status: 500 });
  }
}
