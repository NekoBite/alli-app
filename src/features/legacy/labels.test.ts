import type { LegacyStatus } from '@/services/api/legacy';
import { canRequest, formatAmount, legacySummary, tierName } from './labels';

const base: LegacyStatus = { prompt: true, match: null, claimed: null, request: null };
const request = (status: 'open' | 'needs_info' | 'approved' | 'rejected') => ({
  id: 1, kind: 'manual' as const, status, oldEmail: null, oldWallet: null, oldSponsor: null, contact: 'x', details: null,
  createdAt: '', updatedAt: '', decisionNote: null, unread: false, messages: [],
});
const account = { email: 'a@b.c', tier: 'GOLD', registeredAt: null, alli: '1', usdt: '0', referralEarned: null, questsDone: null, directReferrals: 0 };

describe('legacy labels', () => {
  it('formats decimal strings with grouping and without float rounding', () => {
    expect(formatAmount('50844015.804400000000000000')).toBe('50,844,015.8044');
    expect(formatAmount('290000')).toBe('290,000');
    expect(formatAmount('0.000000000000000001', 18)).toBe('0.000000000000000001');
    expect(formatAmount('12.250')).toBe('12.25');
    expect(formatAmount(null)).toBe('0');
    expect(formatAmount('-5.5')).toBe('-5.5');
  });

  it('names tiers', () => {
    expect(tierName('SILVER')).toBe('Silver');
    expect(tierName(null)).toBe('Unknown');
  });

  it('summarises the status for the Account menu', () => {
    expect(legacySummary(base)).toBeUndefined();
    expect(legacySummary({ ...base, match: { ...account, movesNow: true } })).toBe('Found');
    expect(legacySummary({ ...base, request: request('needs_info') })).toBe('Reply needed');
    expect(legacySummary({ ...base, request: request('open') })).toBe('Checking');
    expect(legacySummary({ ...base, claimed: { ...account, movedAt: '' } })).toBe('Moved');
  });

  it('allows a new request only when none is open and nothing was moved', () => {
    expect(canRequest(base)).toBe(true);
    expect(canRequest({ ...base, request: request('open') })).toBe(false);
    expect(canRequest({ ...base, request: request('rejected') })).toBe(true);
    expect(canRequest({ ...base, claimed: { ...account, movedAt: '' } })).toBe(false);
  });
});
