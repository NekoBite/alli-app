import type { Account } from '@/services/api';
import { dayKey } from '@/utils/time';

import { isMuted, noticeContent, noticeKind } from './notice';

const account = (over: Partial<Account> = {}): Account => ({
  email: null,
  username: 'runner',
  joinedAt: '2026-11-01T00:00:00.000Z',
  hasPassword: true,
  needsPassword: false,
  sponsor: null,
  balance: '0',
  depositAddress: null,
  membership: { active: false, expiresAt: null },
  runCredits: 0,
  referralLink: null,
  membershipPrice: '25.000000',
  membershipDays: 30,
  runCyclesPerMembership: 30,
  membershipPerks: { commission: true, withdrawals: true, shoe: { name: 'Gold', starsPerReward: 2, stepsPerReward: 200, better: true } },
  extraRuns: { price: '0.84', onSale: true, maxPerMonth: 300, boughtThisMonth: 0 },
  withdrawals: { enabled: true, min: '10', fee: '1', dailyLimit: '1000' },
  ...over,
});
const expired = { active: false, expiresAt: '2026-12-01T12:00:00.000Z' };

describe('noticeKind', () => {
  it('asks someone who never had a membership to join, and tells a lapsed member it expired', () => {
    expect(noticeKind(account())).toBe('join');
    expect(noticeKind(account({ membership: expired }))).toBe('expired');
  });
  it('shows nothing while a membership runs', () => {
    expect(noticeKind(account({ membership: { active: true, expiresAt: '2027-01-01T00:00:00.000Z' } }))).toBeNull();
  });
});

describe('noticeContent', () => {
  it('states the live price and length', () => {
    const c = noticeContent(account({ membershipPrice: '40', membershipDays: 60 }), 'join');
    expect(c.price).toBe('40.00 USDT');
    expect(c.period).toBe('for 60 days');
    expect(c.points).toHaveLength(5);
    expect(c.points).toContain('Gold shoes: 2 stars every 200 steps');
  });
  it('leaves out benefits the settings do not give', () => {
    const c = noticeContent(
      account({
        membershipPerks: { commission: false, withdrawals: false, shoe: null },
        extraRuns: { price: '0', onSale: false, maxPerMonth: 0, boughtThisMonth: 0 },
        runCyclesPerMembership: 1,
      }),
      'join',
    );
    expect(c.points).toEqual(['1 run cycle to earn stars from your steps']);
  });
  it('tells a lapsed member which run cycles they keep, and only when they have some', () => {
    expect(noticeContent(account({ membership: expired, runCredits: 12 }), 'expired').keeps).toContain('12 run cycles');
    expect(noticeContent(account({ membership: expired }), 'expired').keeps).toBeNull();
  });
});

describe('not again today', () => {
  const now = new Date(2026, 11, 22, 23, 59);
  const mute = { who: 'runner', kind: 'join' as const, day: dayKey(now) };
  it('holds for that member, that notice and that day only', () => {
    expect(isMuted(mute, 'runner', 'join', now)).toBe(true);
    expect(isMuted(mute, 'runner', 'join', new Date(2026, 11, 23, 0, 1))).toBe(false);
    expect(isMuted(mute, 'runner', 'expired', now)).toBe(false);
    expect(isMuted(mute, 'someone', 'join', now)).toBe(false);
    expect(isMuted(null, 'runner', 'join', now)).toBe(false);
  });
});
