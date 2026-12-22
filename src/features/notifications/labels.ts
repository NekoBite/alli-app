import type { IconName } from '@/components';

/** The icon in each notice's well, and whether it is a warning (amber) rather than good news (green). */
export function noticeIcon(kind: string): { icon: IconName; tone: 'outline' | 'warn' } {
  switch (kind) {
    case 'team_signup':
      return { icon: 'addUser', tone: 'outline' };
    case 'commission':
      return { icon: 'coins', tone: 'outline' };
    case 'missed_commission':
      return { icon: 'warning', tone: 'warn' };
    case 'membership':
      return { icon: 'verified', tone: 'outline' };
    case 'membership_expiring':
      return { icon: 'time', tone: 'warn' };
    case 'deposit':
      return { icon: 'arrowDownLeft', tone: 'outline' };
    case 'withdrawal':
      return { icon: 'arrowUpRight', tone: 'outline' };
    case 'transfer_in':
      // Money a member sent you.
      return { icon: 'arrowDownLeft', tone: 'outline' };
    case 'transfer_out':
      // Money you sent a member.
      return { icon: 'arrowUpRight', tone: 'outline' };
    case 'legacy':
      return { icon: 'refresh', tone: 'outline' };
    case 'support':
      // Staff answered a problem you reported.
      return { icon: 'message', tone: 'outline' };
    default:
      return { icon: 'notification', tone: 'outline' };
  }
}

/** "now", "12m", "5h", "Yesterday", "3d", then the date ("20 Nov"). */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'Yesterday';
  if (d < 7) return `${d}d`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The bell's badge: the count, or "99+". */
export const badgeLabel = (unread: number) => (unread > 99 ? '99+' : String(unread));

/** Only screens of this app are opened from a notice; anything else (an https link) opens in the browser. */
export const isAppPath = (link: string | null | undefined): boolean => !!link && /^\/[A-Za-z0-9/_\-?=&.]*$/.test(link);
