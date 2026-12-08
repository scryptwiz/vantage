# Vantage — multi-venue Solana prediction terminal

Cross-venue intelligence for prediction markets, with every AI call committed to
**Solana** and trades you can sign against **PREDICT** (pm-AMM) on devnet.

Live: connect a wallet → Markets / Radar / case Analyze → Ledger / Portfolio.

## Built during the hackathon

Extended the existing Polymarket intelligence terminal with:

| Surface | What shipped |
|---|---|
| **Markets** | Venue strip for Polymarket · Jupiter · PREDICT (World planned); 1h change + “also on” tags |
| **Case page** | 7-day probability chart, trade preview (quote + Open on Jupiter / Review on PREDICT), Launch on Solana, structured Market intelligence panel |
| **Radar** | Price anomalies, volume spikes, catalyst alerts, cross-venue $100 fill comparison |
| **Portfolio** | mUSDC balance, faucet proxy, review + wallet-signed pm-AMM swap, Solscan confirmation |
| **Verdict Ledger** | Analyze commits `sha256(evidence)` onchain; resolve cron scores Brier; public `/ledger` |
| **Anchor program** | `programs/verdict_ledger` (Tracker + Verdict PDAs). Memo fallback until `LEDGER_PROGRAM_ID` is set |

**Why Solana:** Jupiter Prediction API for Solana-native books, PREDICT pm-AMM for
in-app signed trades, and an onchain Verdict Ledger so model calls are immutable
before the outcome is known.

## Stack

- Next.js 16 · bun · Neon Postgres · Tailwind
- `@solana/web3.js` · wallet-adapter · `@pm-amm/sdk` · `@anchor-lang/core`
- Gemini (verdicts) · Polymarket Gamma/CLOB · Jupiter Prediction API

## Local setup

```bash
bun install
cp .env.example .env.local   # or fill the vars below
bun run db:migrate
bun run dev
```

### Env

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon |
| `CRON_SECRET` | Auth for ingest + ledger resolve |
| `GEMINI_API_KEY` | Verdicts (optional; heuristic fallback) |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Default `https://api.devnet.solana.com` |
| `LEDGER_AUTHORITY_SECRET` | Base58 or JSON array keypair — signs ledger + mirrors |
| `LEDGER_AUTHORITY_PUBKEY` | Public mirror of the authority (display) |
| `LEDGER_PROGRAM_ID` | Optional. Unset → Memo commitments |
| `JUP_API_KEY` | Optional. Keyless Jupiter is ~0.5 rps |
| `MIRROR_DEPOSIT_USDC` | Liquidity seeded on Launch (default 0; needs mUSDC if > 0) |
| `MONID_API_KEY` | Reddit ingest via [Monid Reddit tools](https://app.monid.ai/tools/reddit) (no Reddit OAuth) |

Fund the authority on [faucet.solana.com](https://faucet.solana.com) (devnet SOL)
and claim test mUSDC from Portfolio or
`https://pm-amm-devnet.vercel.app` (wallet must match).

### Seed a demo track record

With the app running and the authority funded:

```bash
bun run seed:solana
bun run seed:solana -- --mirror   # also Launch markets onto PREDICT
```

### Deploy the Verdict Ledger program

See [`programs/verdict_ledger/README.md`](programs/verdict_ledger/README.md).
Until deployed, Memo mode is used automatically.

## Scripts

| Script | |
|---|---|
| `bun run dev` | Next dev (Turbopack) |
| `bun run build` | Production build |
| `bun run db:migrate` | Apply `db/migrations/*.sql` |
| `bun run seed:solana` | Analyze (+ optional `--mirror`) |

Hourly GitHub Actions: news ingest + `/api/ledger/resolve` (needs `APP_URL` +
`CRON_SECRET` repo secrets).

## Credits

- [PREDICT / pm-AMM](https://predict-pm-amm.dev) SDK and helpers (MIT, sparkfun-labs)
- [Jupiter Prediction API](https://developers.jup.ag/docs/prediction)
- Polymarket Gamma + CLOB public APIs
- Solana Memo program for interim commitments
