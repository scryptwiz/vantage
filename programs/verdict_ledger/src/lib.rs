use anchor_lang::prelude::*;

declare_id!("11111111111111111111111111111111");

pub const STANCE_YES: u8 = 0;
pub const STANCE_NO: u8 = 1;
pub const STANCE_STAY_AWAY: u8 = 2;

pub const OUTCOME_YES: u8 = 1;
pub const OUTCOME_NO: u8 = 2;

#[program]
pub mod verdict_ledger {
    use super::*;

    pub fn init_tracker(ctx: Context<InitTracker>) -> Result<()> {
        let tracker = &mut ctx.accounts.tracker;
        tracker.authority = ctx.accounts.authority.key();
        tracker.total = 0;
        tracker.resolved = 0;
        tracker.correct = 0;
        tracker.scored = 0;
        tracker.brier_sum_bps = 0;
        tracker.bump = ctx.bumps.tracker;
        Ok(())
    }

    pub fn record_verdict(
        ctx: Context<RecordVerdict>,
        market_hash: [u8; 32],
        stance: u8,
        confidence_bps: u16,
        yes_price_bps: u16,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        require!(stance <= STANCE_STAY_AWAY, LedgerError::InvalidStance);
        require!(confidence_bps <= 10_000, LedgerError::InvalidBps);
        require!(yes_price_bps <= 10_000, LedgerError::InvalidBps);

        let tracker = &mut ctx.accounts.tracker;
        let verdict = &mut ctx.accounts.verdict;
        verdict.authority = tracker.authority;
        verdict.index = tracker.total;
        verdict.market_hash = market_hash;
        verdict.stance = stance;
        verdict.confidence_bps = confidence_bps;
        verdict.yes_price_bps = yes_price_bps;
        verdict.evidence_hash = evidence_hash;
        verdict.created_at = Clock::get()?.unix_timestamp;
        verdict.resolved = false;
        verdict.outcome = 0;
        verdict.correct = false;
        verdict.brier_bps = 0;
        verdict.bump = ctx.bumps.verdict;

        tracker.total = tracker.total.checked_add(1).ok_or(LedgerError::Overflow)?;
        Ok(())
    }

    pub fn resolve_verdict(ctx: Context<ResolveVerdict>, outcome: u8) -> Result<()> {
        require!(
            outcome == OUTCOME_YES || outcome == OUTCOME_NO,
            LedgerError::InvalidOutcome
        );
        let verdict = &mut ctx.accounts.verdict;
        require!(!verdict.resolved, LedgerError::AlreadyResolved);

        let tracker = &mut ctx.accounts.tracker;
        verdict.resolved = true;
        verdict.outcome = outcome;
        tracker.resolved = tracker.resolved.checked_add(1).ok_or(LedgerError::Overflow)?;

        if verdict.stance == STANCE_STAY_AWAY {
            return Ok(());
        }

        let correct = (verdict.stance == STANCE_YES && outcome == OUTCOME_YES)
            || (verdict.stance == STANCE_NO && outcome == OUTCOME_NO);

        // Probability the call assigned to YES, in bps.
        let p_yes: i64 = if verdict.stance == STANCE_YES {
            verdict.confidence_bps as i64
        } else {
            10_000 - verdict.confidence_bps as i64
        };
        let o: i64 = if outcome == OUTCOME_YES { 10_000 } else { 0 };
        let diff = p_yes - o;
        let brier_bps = ((diff * diff) / 10_000) as u16;

        verdict.correct = correct;
        verdict.brier_bps = brier_bps;
        tracker.scored = tracker.scored.checked_add(1).ok_or(LedgerError::Overflow)?;
        if correct {
            tracker.correct = tracker.correct.checked_add(1).ok_or(LedgerError::Overflow)?;
        }
        tracker.brier_sum_bps = tracker
            .brier_sum_bps
            .checked_add(brier_bps as u64)
            .ok_or(LedgerError::Overflow)?;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitTracker<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Tracker::INIT_SPACE,
        seeds = [b"tracker", authority.key().as_ref()],
        bump
    )]
    pub tracker: Account<'info, Tracker>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RecordVerdict<'info> {
    #[account(
        mut,
        seeds = [b"tracker", authority.key().as_ref()],
        bump = tracker.bump,
        has_one = authority
    )]
    pub tracker: Account<'info, Tracker>,
    #[account(
        init,
        payer = authority,
        space = 8 + Verdict::INIT_SPACE,
        seeds = [b"verdict", authority.key().as_ref(), &tracker.total.to_le_bytes()],
        bump
    )]
    pub verdict: Account<'info, Verdict>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveVerdict<'info> {
    #[account(
        mut,
        seeds = [b"tracker", authority.key().as_ref()],
        bump = tracker.bump,
        has_one = authority
    )]
    pub tracker: Account<'info, Tracker>,
    #[account(
        mut,
        seeds = [b"verdict", authority.key().as_ref(), &verdict.index.to_le_bytes()],
        bump = verdict.bump,
        has_one = authority
    )]
    pub verdict: Account<'info, Verdict>,
    pub authority: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct Tracker {
    pub authority: Pubkey,
    pub total: u32,
    pub resolved: u32,
    pub correct: u32,
    pub scored: u32,
    pub brier_sum_bps: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Verdict {
    pub authority: Pubkey,
    pub index: u32,
    pub market_hash: [u8; 32],
    pub stance: u8,
    pub confidence_bps: u16,
    pub yes_price_bps: u16,
    pub evidence_hash: [u8; 32],
    pub created_at: i64,
    pub resolved: bool,
    pub outcome: u8,
    pub correct: bool,
    pub brier_bps: u16,
    pub bump: u8,
}

#[error_code]
pub enum LedgerError {
    #[msg("Stance must be 0 (yes), 1 (no) or 2 (stay away)")]
    InvalidStance,
    #[msg("Basis points must be between 0 and 10000")]
    InvalidBps,
    #[msg("Outcome must be 1 (yes) or 2 (no)")]
    InvalidOutcome,
    #[msg("Verdict already resolved")]
    AlreadyResolved,
    #[msg("Counter overflow")]
    Overflow,
}
