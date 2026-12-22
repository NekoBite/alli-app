import type { Account } from '@/services/api';
import { formatMoney, formatPoints } from '@/utils/format';
import { dayKey } from '@/utils/time';

/** `join`: never had a membership. `expired`: had one, and it has run out. */
export type NoticeKind = 'join' | 'expired';

export type NoticeContent = {
  kind: NoticeKind;
  /** The headline over the picture: a small line, then the big one. */
  lead: string;
  title: string;
  body: string;
  /** The heading over the list, then what a membership gives (`join`) or what has stopped (`expired`). */
  listTitle: string;
  points: string[];
  /** What the member keeps, so an expired notice does not suggest more is lost than is. */
  keeps: string | null;
  price: string;
  period: string;
  cta: string;
};

/** "Don't show this again today", as stored on the device: one member, one notice, one local day. */
export type NoticeMute = { who: string; kind: NoticeKind; day: string };

/** Where both notices lead: the USDT balance, on its Buy tab. */
export const MEMBERSHIP_PURCHASE_ROUTE = '/account/balance?tab=buy' as const;

/** Which notice this account should see, or null with a membership running. The server decides what is active. */
export function noticeKind(account: Pick<Account, 'membership'>): NoticeKind | null {
  if (account.membership.active) return null;
  return account.membership.expiresAt ? 'expired' : 'join';
}

export function isMuted(mute: NoticeMute | null, who: string, kind: NoticeKind, now: Date): boolean {
  return !!mute && mute.who === who && mute.kind === kind && mute.day === dayKey(now);
}

const cycles = (n: number) => `${formatPoints(n)} run cycle${n === 1 ? '' : 's'}`;

/**
 * The words of a notice, from the live settings. Staff change prices and rules in the back office, so a benefit is
 * listed only when it is true for this member now.
 */
export function noticeContent(account: Account, kind: NoticeKind): NoticeContent {
  const expired = kind === 'expired';
  const perks = account.membershipPerks;
  const points: string[] = [];

  if (account.runCyclesPerMembership > 0) {
    points.push(
      expired
        ? `${cycles(account.runCyclesPerMembership)} with every renewal`
        : `${cycles(account.runCyclesPerMembership)} to earn stars from your steps`,
    );
  }
  if (perks?.commission) {
    points.push('USDT commission when your team buys');
  }
  if (perks?.shoe) {
    const { name, starsPerReward, stepsPerReward, better } = perks.shoe;
    points.push(
      better
        ? `${name} shoes: ${starsPerReward} star${starsPerReward === 1 ? '' : 's'} every ${formatPoints(stepsPerReward)} steps`
        : `${expired ? 'Your ' : ''}${name} shoe tier`,
    );
  }
  if (perks?.withdrawals) points.push(expired ? 'Withdrawing all your earnings' : 'Withdraw all your earnings');
  if (account.extraRuns.onSale) points.push(expired ? 'Buying extra run cycles' : 'Buy extra run cycles any time');

  const until = account.membership.expiresAt
    ? new Date(account.membership.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '';
  return {
    kind,
    lead: expired ? 'Your membership has' : 'Become an',
    title: expired ? 'EXPIRED' : 'ALLI RUN MEMBER',
    body: expired
      ? `Your Run Membership ended on ${until}.`
      : 'Get more from every step with a Run Membership.',
    listTitle: expired ? 'What you lose without it' : 'What you get',
    points,
    keeps: expired && account.runCredits > 0 ? `You keep your ${cycles(account.runCredits)}. They never expire.` : null,
    price: `${formatMoney(Number(account.membershipPrice))} USDT`,
    period: `for ${account.membershipDays} days`,
    cta: expired ? 'Renew membership' : 'Get membership',
  };
}
