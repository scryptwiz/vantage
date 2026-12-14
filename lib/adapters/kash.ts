/**
 * Kash Public Embed API — read-only market list / search (no API key).
 * App links follow staging vs production from env (same as create API).
 * https://docs.kash.bot/developer-docs/public-embed-api/overview
 */

const USDC = 1_000_000;

/** Web app origin: staging.kash.bot (test) or app.kash.bot (live). */
export function kashAppOrigin(): string {
  const explicit = process.env.NEXT_PUBLIC_KASH_APP_ORIGIN?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const apiBase = process.env.KASH_API_BASE?.trim() ?? "";
  const key = process.env.KASH_API_KEY?.trim() ?? "";
  if (apiBase.includes("staging") || key.startsWith("kash_test_")) {
    return "https://staging.kash.bot";
  }
  return "https://app.kash.bot";
}

function embedApiBase(): string {
  return `${kashAppOrigin()}/api`;
}

export type KashMarket = {
  id: string;
  title: string;
  description: string | null;
  resolutionCriteria: string | null;
  category: string;
  status: string;
  tradeable: boolean;
  yesPrice: number | null;
  noPrice: number | null;
  volumeUsd: number;
  endsAt: string | null;
  freezeAt: string | null;
  contractAddress: string | null;
  chain: "solana" | "evm" | "unknown";
  outcomeCount: number;
  outcomes: Array<{ index: number; label: string; probability: number | null }>;
  url: string;
};

/** Kash market ids are UUIDs (distinct from Polymarket condition hex). */
export function isKashMarketId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    id.trim()
  );
}

type RawOutcome = {
  outcomeIndex?: number;
  index?: number;
  label?: string;
  impliedChance?: number | null;
  probability?: number | null;
};

type RawMarket = {
  id: string;
  title?: string | null;
  question?: string | null;
  description?: string | null;
  status?: string | null;
  tradable?: boolean;
  tradeable?: boolean;
  frozen?: boolean;
  isResolved?: boolean;
  category?: string | null;
  endTime?: number | null;
  expiresAt?: number | null;
  freezeAt?: number | null;
  totalVolume?: number | null;
  outcomeCount?: number | null;
  outcomes?: RawOutcome[] | null;
  currentImpliedChance?: number | null;
  priceKnown?: boolean;
  contractAddress?: string | null;
  chainId?: number | null;
  chain?: string | null;
  resolutionCriteria?: string | null;
};

function headers(): HeadersInit {
  return { accept: "application/json" };
}

async function getJson<T>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const res = await fetch(`${embedApiBase()}${path}`, {
      headers: headers(),
      next: { revalidate },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function kashMarketUrl(id: string): string {
  return `${kashAppOrigin()}/markets/${encodeURIComponent(id)}`;
}

/** Draft / in-review market request in the Kash app. */
export function kashRequestUrl(requestId: string): string {
  const id = requestId.replace(/^req:/i, "").trim();
  return `${kashAppOrigin()}/requests/${encodeURIComponent(id)}`;
}

export function parseKashRequestId(ref: string | null | undefined): string | null {
  const raw = ref?.trim() ?? "";
  if (!raw.toLowerCase().startsWith("req:")) return null;
  const id = raw.slice(4).trim();
  return id || null;
}

function epochToIso(v: number | null | undefined): string | null {
  if (v == null || !Number.isFinite(Number(v))) return null;
  const n = Number(v);
  // Embed API mixes ms (endTime) and seconds (expiresAt / freezeAt).
  const ms = n > 1e12 ? n : n * 1000;
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function volumeUsd(raw: number | null | undefined): number {
  if (raw == null || !Number.isFinite(Number(raw)) || Number(raw) <= 0) return 0;
  return Number(raw) / USDC;
}

function chainOf(m: RawMarket): KashMarket["chain"] {
  // 9000001 = Solana mainnet markets; 9000002 = Solana staging/devnet.
  if (m.chain === "solana" || m.chainId === 9000001 || m.chainId === 9000002) {
    return "solana";
  }
  if (m.chain === "evm" || (m.chainId != null && m.chainId !== 9000001 && m.chainId !== 9000002)) {
    return "evm";
  }
  // Solana addresses are base58 without 0x.
  if (m.contractAddress && !m.contractAddress.startsWith("0x")) return "solana";
  return "unknown";
}

function outcomeProb(o: RawOutcome): number | null {
  const p = o.impliedChance ?? o.probability;
  if (p == null || !Number.isFinite(Number(p))) return null;
  return Number(p);
}

function mapMarket(m: RawMarket): KashMarket | null {
  const id = m.id?.trim();
  if (!id) return null;
  const title = (m.title ?? m.question ?? "").trim() || id;
  const outcomes = (m.outcomes ?? []).map((o, i) => ({
    index: o.outcomeIndex ?? o.index ?? i,
    label: (o.label ?? `Outcome ${i}`).trim(),
    probability: outcomeProb(o),
  }));

  let yesPrice: number | null = null;
  let noPrice: number | null = null;
  if (m.priceKnown === false) {
    yesPrice = null;
    noPrice = null;
  } else if (outcomes.length >= 2) {
    const byIndex = [...outcomes].sort((a, b) => a.index - b.index);
    yesPrice = byIndex[0]?.probability ?? null;
    noPrice = byIndex[1]?.probability ?? null;
  } else if (m.currentImpliedChance != null && Number.isFinite(m.currentImpliedChance)) {
    yesPrice = Number(m.currentImpliedChance);
    noPrice = 1 - yesPrice;
  }

  const tradeable = Boolean(m.tradable ?? m.tradeable);

  return {
    id,
    title,
    description: m.description?.trim() || null,
    resolutionCriteria: m.resolutionCriteria?.trim() || null,
    category: (m.category ?? "all").trim() || "all",
    status: (m.status ?? "ACTIVE").trim(),
    tradeable,
    yesPrice,
    noPrice,
    volumeUsd: volumeUsd(m.totalVolume),
    endsAt: epochToIso(m.endTime ?? m.expiresAt),
    freezeAt: epochToIso(m.freezeAt),
    contractAddress: m.contractAddress ?? null,
    chain: chainOf(m),
    outcomeCount: m.outcomeCount ?? outcomes.length,
    outcomes,
    url: kashMarketUrl(id),
  };
}

export async function listKashMarkets(opts?: {
  limit?: number;
  offset?: number;
  category?: string;
  search?: string;
  /** Prefer Solana books when the embed API exposes chain filters (best-effort). */
  solanaOnly?: boolean;
}): Promise<KashMarket[]> {
  const limit = Math.min(Math.max(opts?.limit ?? 40, 1), 100);
  const offset = Math.max(opts?.offset ?? 0, 0);
  const params = new URLSearchParams({
    status: "active",
    tradableOnly: "true",
    limit: String(limit),
    offset: String(offset),
    sortBy: "total_volume",
    sortOrder: "desc",
  });
  const category = opts?.category?.trim();
  if (category && category !== "all") params.set("category", category);
  const search = opts?.search?.trim();
  if (search && search.length >= 1) params.set("search", search.slice(0, 120));

  const json = await getJson<{ markets?: RawMarket[] }>(
    `/markets?${params.toString()}`,
    45
  );
  const mapped = (json?.markets ?? [])
    .map(mapMarket)
    .filter((m): m is KashMarket => m != null);

  if (opts?.solanaOnly === false) return mapped;
  // Prefer Solana; if none tagged, return the full page so the tab is never empty.
  const solana = mapped.filter((m) => m.chain === "solana");
  return solana.length > 0 ? solana : mapped;
}

export async function searchKashMarkets(
  query: string,
  limit = 40
): Promise<KashMarket[]> {
  const q = query.trim();
  if (q.length < 1) return listKashMarkets({ limit });
  return listKashMarkets({ limit, search: q });
}

export async function getKashMarket(id: string): Promise<KashMarket | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const json = await getJson<{ market?: RawMarket; data?: RawMarket }>(
    `/markets/${encodeURIComponent(trimmed)}`,
    30
  );
  const raw = json?.market ?? json?.data;
  return raw ? mapMarket(raw) : null;
}
