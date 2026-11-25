import { isAllirun, isMock } from '@/config/env';
import { delay, request } from './client';

/**
 * The bell: notices about the member's team, commissions, deposits and withdrawals, their membership, their old AURA
 * RUN account, and announcements from the ALLI team. The live server keeps them; `link` is a screen of the app to open.
 */
export type NoticeKind =
  | 'team_signup'
  | 'commission'
  | 'missed_commission'
  | 'membership'
  | 'membership_expiring'
  | 'deposit'
  | 'withdrawal'
  | 'transfer_in'
  | 'transfer_out'
  | 'legacy'
  | 'announcement';

export type Notice = {
  id: number;
  kind: NoticeKind | string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
};

export type NoticePage = {
  items: Notice[];
  unread: number;
  /** Pass as `before` for the next (older) page; null when there is none. */
  nextBefore: number | null;
  /** Emails about the team, commissions and announcements are on. */
  emailNotifications: boolean;
};

export interface NotificationsApi {
  list(options?: { before?: number | null; limit?: number }): Promise<NoticePage>;
  /** Marks these read, or every notice when `ids` is empty. Returns how many are still unread. */
  markRead(ids?: number[]): Promise<{ unread: number }>;
  setEmail(on: boolean): Promise<{ emailNotifications: boolean }>;
}

const allirun: NotificationsApi = {
  list: ({ before = null, limit = 30 } = {}) =>
    request<NoticePage>(`/api/me/notifications?limit=${limit}${before ? `&before=${before}` : ''}`),
  markRead: (ids = []) => request<{ unread: number }>('/api/me/notifications/read', { method: 'POST', body: { ids } }),
  setEmail: (on) => request<{ emailNotifications: boolean }>('/api/me/notifications/email', { method: 'PUT', body: { on } }),
};

/** Back ends without notices: an empty bell. */
const none: NotificationsApi = {
  list: async () => ({ items: [], unread: 0, nextBefore: null, emailNotifications: true }),
  markRead: async () => ({ unread: 0 }),
  setEmail: async (on) => ({ emailNotifications: on }),
};

// ---------------------------------------------------------------- mock: a few of each kind, for review

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const mockItems: Notice[] = [
  { id: 6, kind: 'commission', title: 'You earned 5 USDT', body: '@mint_runner (Gen 1 in your team) bought a membership. 5 USDT commission is in your balance.', link: '/referrals/run', read: false, createdAt: ago(12) },
  { id: 5, kind: 'team_signup', title: 'New member in your team', body: 'm*****@gmail.com just joined ALLI APP with your invite link. You earn commission when they buy a membership.', link: '/referrals/run', read: false, createdAt: ago(55) },
  { id: 4, kind: 'announcement', title: 'New season starts Monday', body: 'Run 6,000 steps a day this week to earn double stars.\n\nGood luck!', link: '/', read: false, createdAt: ago(60 * 5) },
  { id: 3, kind: 'deposit', title: '30 USDT deposit received', body: '30 USDT arrived at your deposit address and is in your ALLI APP balance.', link: '/account/balance', read: true, createdAt: ago(60 * 26) },
  { id: 2, kind: 'missed_commission', title: 'You missed 1.25 USDT', body: '@sun_jogger (Gen 2 in your team) bought a membership, but your membership is not active, so the 1.25 USDT commission was not paid. Renew your membership to earn from your team again.', link: '/account/balance', read: true, createdAt: ago(60 * 24 * 3) },
  { id: 1, kind: 'membership', title: 'Membership active until 20 Dec 2026', body: 'You paid 25 USDT for an ALLI APP membership. It is active until 20 Dec 2026, and 30 run cycles were added.', link: '/run', read: true, createdAt: ago(60 * 24 * 9) },
];
let mockEmail = true;
const mockUnread = () => mockItems.filter((n) => !n.read).length;

const mock: NotificationsApi = {
  list: ({ before = null, limit = 30 } = {}) => {
    const rest = mockItems.filter((n) => !before || n.id < before);
    const items = rest.slice(0, limit);
    return delay({ items: structuredClone(items), unread: mockUnread(), nextBefore: rest.length > limit ? items.at(-1)!.id : null, emailNotifications: mockEmail });
  },
  markRead: (ids = []) => {
    for (const n of mockItems) if (!ids.length || ids.includes(n.id)) n.read = true;
    return delay({ unread: mockUnread() }, 150);
  },
  setEmail: (on) => {
    mockEmail = on;
    return delay({ emailNotifications: on }, 200);
  },
};

export const notificationsApi: NotificationsApi = isAllirun ? allirun : isMock ? mock : none;
