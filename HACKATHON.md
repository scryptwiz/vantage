# Solana Perps / Prediction Markets hackathon — Vantage

## Tagline (≤10 words)

Multi-venue prediction terminal with onchain AI commitments.

## Short description (≈1–2 sentences / 280–400 chars)

**Vantage** is a Solana-native prediction terminal that researches Polymarket, Jupiter, and PREDICT in one place, commits every AI verdict onchain before the outcome is known, and lets you create markets and sign PREDICT trades from the same UI.

## Elevator (one paragraph)

Vantage unifies fragmented prediction venues into a single trading terminal: browse grouped markets, spot radar anomalies and cross-venue fills, run AI analysis whose evidence hash is committed to Solana, then create or trade on PREDICT (pm-AMM) with a connected wallet. Judges can verify commitments on Solscan and score the model after resolution via a public Verdict Ledger.

---

## Markdown description (paste into GitHub / Devfolio / Notion)

```markdown
# Vantage

Vantage is a prediction market intelligence and execution platform built to solve the fragmentation of information, research and trading across the prediction market ecosystem.

While prediction markets make it possible to trade on real-world outcomes, identifying opportunities, evaluating information and finding the best execution venue remain disconnected processes.

Vantage brings these together through a unified interface that enables users to:

- **Discover markets:** Explore trading opportunities across multiple prediction market platforms.
- **AI-powered intelligence:** Evaluate markets through real-time, evidence-backed verdicts, supporting arguments, counterarguments and resolution risk analysis.
- **Radar:** Identify cross-venue pricing discrepancies, unusual market activity, volume spikes and emerging catalysts.
- **News intelligence:** Track developments influencing market probabilities and identify emerging events that could become tradeable markets.
- **Market creation:** Turn emerging events into tradeable prediction markets on Solana.
- **Cross-venue execution:** Compare trading opportunities and access integrated execution venues.
- **Verdict Ledger:** Establish AI accountability by committing verdicts on-chain before market resolution and evaluating their performance against actual outcomes.

Vantage currently integrates Polymarket, Jupiter, Predict PM-AMM (Solana devnet), and Kash (live market browse via public embed API; trade on app.kash.bot).

Our vision is to build the intelligence infrastructure for prediction markets, enabling both experienced traders and newcomers to make better-informed decisions without navigating fragmented platforms and research tools.

**Vantage — See beyond the odds**
```

---

## Full hackathon description (long form)

### Project name

**Vantage**

### One-liner

A multi-venue Solana prediction terminal: research Polymarket, Jupiter, and PREDICT together, commit every AI call onchain, create markets, and sign trades in one UI.

### What we built

Vantage extends a prediction-intelligence terminal into a full Solana demo loop:

1. **Cross-venue markets**  
   Browse Polymarket (event-grouped outcomes), Jupiter Prediction, and PREDICT (pm-AMM on Solana Devnet). Related legs (e.g. Barcelona vs Man City → home / draw / away) collapse under one event and expand on demand. “Also on” tags show where the same contract appears elsewhere.

2. **Radar**  
   Surfaces price anomalies, volume spikes, news catalysts matched to open markets, headlines with **no market yet** (create funnel), and a cross-venue table for a $100 YES fill—with an explicit disclaimer that spreads are not guaranteed arb.

3. **Case intelligence + Verdict Ledger**  
   On a market case, traders see prices, a probability chart, and trade preview (Polymarket / Jupiter / PREDICT). **Analyze** packs evidence, hashes it, and commits that hash on Solana (custom Verdict Ledger program, with Memo fallback until deploy). After Polymarket settles, a resolve cron scores Brier. Anyone can open **Ledger**, inspect calibration, and **Verify** that the stored hash matches.

4. **Create market & My markets**  
   Manual draft form (question, YES/NO, deadline, resolution) with venue picker. PREDICT publishes live via authority-signed `createMarket` with bootstrap liquidity. Kash / World stay staged until create rails exist. My markets is wallet-scoped (signed proof) so another account cannot list your drafts.

5. **Portfolio & execution**  
   Connect Phantom (Devnet), claim test mUSDC, review a PREDICT swap, sign in-wallet, and open the confirmation on Solscan. Empty pools can be seeded for the demo.

6. **News ingest**  
   RSS + X + Reddit (via Monid tools, no Reddit OAuth) keep the radar corpus fresh on a cron.

### Problem

- Signal and liquidity live on different venues with different settlement rules.
- AI “research” in trading UIs is usually chatty and forgettable—no cryptographic commitment before resolution.
- Creating and trading Solana prediction markets still feels bolted onto separate explorers and faucets.

### Solution / uniqueness

Vantage is not another single-venue front-end. It is a **terminal**: research across venues, **prove** what the model saw on Solana before the outcome, **create** on PREDICT, and **trade** with the same wallet. The Verdict Ledger turns AI from a black box into an auditable track record judges (and users) can verify.

### Tech stack

| Layer | Choices |
|---|---|
| App | Next.js 16, TypeScript, bun, Tailwind |
| Data | Neon Postgres, hourly ingest cron |
| Solana | `@solana/web3.js`, wallet-adapter, Devnet RPC |
| Trading | `@pm-amm/sdk` (PREDICT), Jupiter Prediction API |
| Intelligence | Gemini verdicts, Polymarket Gamma/CLOB |
| Onchain | Anchor `verdict_ledger` (Tracker + Verdict PDAs); Memo commitment fallback |
| Social ingest | Monid Reddit API (+ RSS / X) |

### How to demo (≈90s)

1. **Markets** — Venue strip; expand a multi-leg sports event; note “also on”.
2. **Case** — Chart + trade tabs → **Analyze** → “Committed on Solana” → **Verify**.
3. **Create** — Draft → PREDICT (or stage Kash) → **My markets**.
4. **Radar** — Anomalies / no-market-yet / $100 table (read disclaimer once).
5. **Portfolio** — Devnet wallet → mUSDC → Sign → Solscan.
6. **Ledger** — Stats, calibration, commit/resolve txs.

### Team notes / status

- PREDICT trading and create are on **Solana Devnet** (not mainnet).
- Authority wallet needs Devnet SOL + mUSDC to seed pools and publish.
- Set `MONID_API_KEY` for Reddit ingest; ledger works in Memo mode without `LEDGER_PROGRAM_ID`.

### Links (fill in)

- Live app: `________________`
- Repo: `________________`
- Demo video: `________________`
- Solscan sample commit: `________________`
