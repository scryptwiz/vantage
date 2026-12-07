# Verdict Ledger (Anchor)

Custom Solana program that stores AI market calls as PDAs and scores them when
the market resolves. Source of truth for the `/ledger` page when
`LEDGER_PROGRAM_ID` is set.

## Instructions

| Instruction | Purpose |
|---|---|
| `init_tracker` | Create the authority's `Tracker` PDA |
| `record_verdict` | Append a `Verdict` PDA (market hash, stance, confidence, price, evidence hash) |
| `resolve_verdict` | Set outcome, mark correct / Brier (stay_away is unscored) |

Seeds: `["tracker", authority]`, `["verdict", authority, total.to_le_bytes()]`.

## Deploy (devnet)

Requires the Solana CLI, Anchor 0.31, and ~1.5 SOL on the deploy key.

```bash
# once CLI is installed
solana config set --url https://api.devnet.solana.com
solana-keygen new -o ~/.config/solana/id.json   # if needed
# fund via https://faucet.solana.com
anchor build
anchor deploy --provider.cluster devnet
```

Then set in `.env.local` / Vercel:

```
LEDGER_PROGRAM_ID=<deployed program id>
```

Until that is set, the TypeScript client in `lib/solana/ledger.ts` falls back to
**Memo program** commitments (`vantage:v1:record|…` / `vantage:v1:resolve|…`)
so the demo works without a custom program id. The TypeScript client encodes
instructions by discriminator (`sha256("global:name")[0..8]`) so no IDL is
required at runtime.

## Placeholder program id

`declare_id!("1111…")` in `src/lib.rs` is a placeholder. Replace it with the
deployed id (or run `anchor keys sync` after `anchor build`) before verifying
on-chain against the program.
