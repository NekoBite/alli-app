import type { LegacyRequest, LegacyStatus } from '@/services/api/legacy';

/** "50844015.8044" → "50,844,015.8044". Decimal strings from the server, never rounded to a float's idea of them. */
export function formatAmount(value: string | null | undefined, maxDecimals = 4): string {
  if (value === null || value === undefined || value === '') return '0';
  const [whole = '0', frac = ''] = String(value).replace(/^\+/, '').split('.');
  const negative = whole.startsWith('-');
  const digits = (negative ? whole.slice(1) : whole).replace(/^0+(?=\d)/, '') || '0';
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const kept = frac.slice(0, maxDecimals).replace(/0+$/, '');
  return `${negative ? '-' : ''}${grouped}${kept ? `.${kept}` : ''}`;
}

/** "SILVER" → "Silver". */
export const tierName = (tier: string | null | undefined) =>
  tier ? `${tier.slice(0, 1).toUpperCase()}${tier.slice(1).toLowerCase()}` : 'Unknown';

export const REQUEST_STATUS: Record<LegacyRequest['status'], { label: string; tone: 'wait' | 'you' | 'done' | 'no' }> = {
  open: { label: 'Our team is checking', tone: 'wait' },
  needs_info: { label: 'Waiting for your answer', tone: 'you' },
  approved: { label: 'Moved to this account', tone: 'done' },
  rejected: { label: 'Not moved', tone: 'no' },
};

/** The one line the Account menu shows next to "Old AURA RUN account". */
export function legacySummary(status: LegacyStatus | null | undefined): string | undefined {
  if (!status) return undefined;
  if (status.claimed) return 'Moved';
  const r = status.request;
  if (r && (r.status === 'open' || r.status === 'needs_info')) return r.status === 'needs_info' ? 'Reply needed' : 'Checking';
  if (status.match) return 'Found';
  return undefined;
}

/** Whether the member can start a new request now. */
export function canRequest(status: LegacyStatus | null | undefined): boolean {
  if (!status || status.claimed) return false;
  const r = status.request;
  return !r || r.status === 'rejected' || r.status === 'approved';
}
