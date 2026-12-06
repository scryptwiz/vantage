# Smoke test — Polymarket live + Neon news only

Markets/trades are **not** stored in Neon. Neon holds **news** (+ embeddings) for on-demand intelligence. Analyze also pulls **Wikipedia** background on demand (not stored).

Requires `.env.local`: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `CRON_SECRET`, `GEMINI_API_KEY`. Optional: `X_BEARER_TOKEN` (skips X feeds if unset). Reddit ingest is deferred.

## Migrate

```bash
bun run db:migrate
```

Applies news-only `unified_events` + drops legacy `market_trades` / `market_news_impacts`.

## Run

```bash
bun run dev
set -a && source .env.local && set +a
```

## 1. Markets (live Polymarket — no DB write)

Open [http://localhost:3000/intelligence](http://localhost:3000/intelligence).

Optional Gamma smoke (does not store):

```bash
curl -s -X POST 'http://localhost:3000/api/ingest/venues?limit=5' \
  -H "Authorization: Bearer $CRON_SECRET"
```

Expect `"stored": false`.

## 2. News → Neon (preferred: one call)

RSS + X upsert, then embed pending rows:

```bash
curl -s -X POST 'http://localhost:3000/api/ingest/news?limit=24' \
  -H "Authorization: Bearer $CRON_SECRET"
```

X only (recent search):

```bash
curl -s -X POST 'http://localhost:3000/api/ingest/social' \
  -H "Authorization: Bearer $CRON_SECRET"
```

### Production schedule (GitHub Actions)

Workflow: [`.github/workflows/ingest-news.yml`](../.github/workflows/ingest-news.yml) — hourly + manual.

Repo secrets (Settings → Secrets and variables → Actions):

| Secret | Example |
|--------|---------|
| `APP_URL` | Final production host only, e.g. `https://vantage-intellig.vercel.app` (https, no trailing slash, no path). Avoid alias domains that 307 elsewhere. |
| `CRON_SECRET` | Same value as Vercel `CRON_SECRET` |

Then Actions → **Ingest news** → **Run workflow** to smoke-test.

Or the two-step flow:

```bash
curl -s -X POST 'http://localhost:3000/api/ingest/rss' \
  -H "Authorization: Bearer $CRON_SECRET"

curl -s -X POST 'http://localhost:3000/api/ingest/embed?limit=32' \
  -H "Authorization: Bearer $CRON_SECRET"
```

## 3. Case → trade + intelligence

1. Open a market → Polymarket link + live WS trades  
2. **Analyze news impact** — embeds market, searches Neon news, fetches Wikipedia background, returns stance (`lean_yes` / `lean_no` / `stay_away`)

## Auth check

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://localhost:3000/api/ingest/news
```

Should print `401`.
