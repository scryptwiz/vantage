# Solana Perps / Prediction Markets hackathon — demo notes

## One-liner

Vantage is a multi-venue prediction terminal: research Polymarket + Jupiter +
PREDICT in one place, commit every AI call to Solana, and sign PREDICT trades
from the same UI.

## Why it belongs on Solana

1. **Immutable oracle track record** — Analyze hashes the evidence pack and
   commits it onchain (custom Verdict Ledger, Memo until deploy). Resolve cron
   scores Brier after Polymarket settles. Judges can Verify in the browser.
2. **Native execution** — Jupiter Prediction API for Solana books; PREDICT
   pm-AMM for in-app wallet-signed swaps on devnet.
3. **Mirror path** — Launch on Solana copies a live Polymarket market onto
   PREDICT so the thesis can trade on-chain today.

## Demo script (~90s)

1. **Markets** — Flip venue cards: Polymarket → Jupiter → PREDICT. Point at
   “also on” tags and 1h change.
2. **Case** — Open a market. Show probability chart + trade preview tabs.
   Hit Analyze → “Committed on Solana” badge → Verify (hash matches).
3. **Launch** — Launch on Solana (if authority funded) → open PREDICT page.
4. **Radar** — Price anomalies / volume / catalysts / cross-venue $100 table.
   Read the disclaimer aloud once.
5. **Portfolio** — Connect wallet (devnet) → Get test mUSDC → Review trade →
   Sign → Solscan link.
6. **Ledger** — Stats, calibration bars, calls table with commit/resolve txs.
