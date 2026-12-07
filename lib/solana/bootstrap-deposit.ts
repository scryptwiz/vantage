/**
 * Seed mUSDC deposited when creating / topping up PREDICT markets.
 * Empty pools reject every swap with InsufficientLiquidity.
 */
export function bootstrapDepositUsdc(): number {
  const raw =
    process.env.MIRROR_DEPOSIT_USDC?.trim() ||
    process.env.CREATE_DEPOSIT_USDC?.trim() ||
    "50";
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 50;
  return Math.min(10_000, n);
}
