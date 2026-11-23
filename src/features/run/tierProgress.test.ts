import { nextTier, stepsPerStar } from './tierProgress';

describe('steps per star', () => {
  it('divides the steps of a reward by the stars it pays', () => {
    expect(stepsPerStar({ stepsPerReward: 6000, starsPerReward: 1 })).toBe(6000);
    expect(stepsPerStar({ stepsPerReward: 200, starsPerReward: 2 })).toBe(100);
    expect(stepsPerStar({ stepsPerReward: 200, starsPerReward: 3 })).toBeCloseTo(66.67, 2);
  });
});

describe('next tier', () => {
  it('is a membership for Leather', () => {
    expect(nextTier('leather')).toEqual({ kind: 'membership', next: 'silver' });
  });

  it('is direct Silver referrals for Silver, with how many are left', () => {
    expect(nextTier('silver', { membershipActive: true, silverDirects: 3, goldDirectReferrals: 5 })).toEqual({
      kind: 'referrals', next: 'gold', have: 3, need: 5, toGo: 2, needsMembership: false,
    });
  });

  it('says when a Silver shoe set by staff still needs a membership for Gold', () => {
    expect(nextTier('silver', { membershipActive: false, silverDirects: 6, goldDirectReferrals: 5 })).toMatchObject({ toGo: 0, needsMembership: true });
  });

  it('falls back to 5 referrals, count unknown, when the back end sends no progress', () => {
    expect(nextTier('silver')).toMatchObject({ have: null, need: 5, toGo: null });
  });

  it('is the top for Gold', () => {
    expect(nextTier('gold', { membershipActive: true, silverDirects: 9, goldDirectReferrals: 5 })).toEqual({ kind: 'top' });
  });
});
