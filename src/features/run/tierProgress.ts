import type { ShoeTierRewards, TierProgress } from '@/services/api';

import type { ShoeTier } from './shoes';

/**
 * Moving up a shoe tier on the live site (the ALLI Run back end decides; this only explains it):
 *
 *   Leather  everyone, from sign-up.
 *   Silver   an active membership.
 *   Gold     an active membership and `goldDirectReferrals` direct referrals (Gen 1) on Silver or better.
 */

/** Gold's referral goal when the back end does not say. */
export const DEFAULT_GOLD_DIRECT_REFERRALS = 5;

/** Steps that earn one star with a tier: 200 steps for 1 star is 200, 200 steps for 2 stars is 100. */
export function stepsPerStar(t: Pick<ShoeTierRewards, 'stepsPerReward' | 'starsPerReward'>): number {
  return t.starsPerReward > 0 ? t.stepsPerReward / t.starsPerReward : t.stepsPerReward;
}

export type NextTier =
  | { kind: 'top' }
  /** Leather: a membership gives Silver. */
  | { kind: 'membership'; next: 'silver' }
  /** Silver: Gold needs `need` direct Silver referrals (`have` so far, null if unknown) and an active membership. */
  | { kind: 'referrals'; next: 'gold'; have: number | null; need: number; toGo: number | null; needsMembership: boolean };

export function nextTier(tier: ShoeTier, progress?: TierProgress): NextTier {
  if (tier === 'gold') return { kind: 'top' };
  if (tier === 'leather') return { kind: 'membership', next: 'silver' };
  const need = progress?.goldDirectReferrals ?? DEFAULT_GOLD_DIRECT_REFERRALS;
  const have = progress ? progress.silverDirects : null;
  return {
    kind: 'referrals',
    next: 'gold',
    have,
    need,
    toGo: have === null ? null : Math.max(0, need - have),
    // A Silver shoe set by staff runs without a membership; Gold still needs one.
    needsMembership: progress ? !progress.membershipActive : false,
  };
}
