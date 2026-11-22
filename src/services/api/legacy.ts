import { isAllirun, isMock } from '@/config/env';
import { delay, request } from './client';

/**
 * The member's old AURA RUN account (the site ALLI Run replaced). Two roads to bring it over:
 *  - `match`: an old account with the member's own email. The sign-in code proved the email, so the member moves
 *    it themselves (`claim`); it moves at once, or waits for staff when the old site never verified that email.
 *  - a request (`createRequest`): the member used another email on AURA RUN, often one with no inbox. Staff find the
 *    old account, may ask questions in the request's conversation, and move it.
 * Amounts are decimal strings, as the server sends them.
 */
export type LegacyAccount = {
  email: string;
  tier: string | null;
  registeredAt: string | null;
  alli: string;
  usdt: string;
  referralEarned: string | null;
  questsDone: number | null;
  /** null: the archive does not have this account's profile page yet, so the number is not known. */
  directReferrals: number | null;
};

export type LegacyRequestStatus = 'open' | 'needs_info' | 'approved' | 'rejected';

export type LegacyMessage = { id: number; author: 'member' | 'staff' | 'system'; body: string; createdAt: string };

export type LegacyRequest = {
  id: number;
  kind: 'email_match' | 'manual';
  status: LegacyRequestStatus;
  oldEmail: string | null;
  oldWallet: string | null;
  oldSponsor: string | null;
  contact: string | null;
  details: string | null;
  createdAt: string;
  updatedAt: string;
  decisionNote: string | null;
  /** Staff wrote something the member has not opened yet. */
  unread: boolean;
  messages: LegacyMessage[];
};

export type LegacyStatus = {
  /** Show the "Were you an AURA RUN member?" step. */
  prompt: boolean;
  /** An old account with the member's own email, not moved yet. `movesNow`: claiming moves it at once. */
  match: (LegacyAccount & { movesNow: boolean; freeMembershipDays?: number }) | null;
  /** The old account already moved to this one. */
  claimed: (LegacyAccount & { movedAt: string }) | null;
  /** The latest request, with its conversation. */
  request: LegacyRequest | null;
};

export type LegacyRequestInput = {
  oldEmail?: string;
  oldWallet?: string;
  oldSponsor?: string;
  /** Phone or LINE ID, so staff can reach a member whose old email has no inbox. */
  contact: string;
  details?: string;
};

export interface LegacyApi {
  status(): Promise<LegacyStatus>;
  claim(): Promise<LegacyStatus>;
  createRequest(input: LegacyRequestInput): Promise<LegacyStatus>;
  reply(requestId: number, body: string): Promise<LegacyStatus>;
  /** "No, I'm new" or "Later": the onboarding step is not shown again. */
  dismiss(): Promise<void>;
  markRead(): Promise<void>;
}

const allirun: LegacyApi = {
  status: () => request<LegacyStatus>('/api/me/legacy'),
  claim: () => request<LegacyStatus>('/api/me/legacy/claim', { method: 'POST' }),
  createRequest: (input) => request<LegacyStatus>('/api/me/legacy/requests', { method: 'POST', body: input }),
  reply: (id, body) => request<LegacyStatus>(`/api/me/legacy/requests/${id}/messages`, { method: 'POST', body: { body } }),
  async dismiss() {
    await request('/api/me/legacy/dismiss', { method: 'POST' });
  },
  async markRead() {
    await request('/api/me/legacy/read', { method: 'POST' });
  },
};

/** The old back end never had AURA RUN members: nothing to bring over. */
const none: LegacyApi = {
  status: async () => ({ prompt: false, match: null, claimed: null, request: null }),
  claim: async () => {
    throw new Error('There is no old AURA RUN account to move.');
  },
  createRequest: async () => {
    throw new Error('Old AURA RUN accounts are moved on the live ALLI Run site.');
  },
  reply: async () => {
    throw new Error('Old AURA RUN accounts are moved on the live ALLI Run site.');
  },
  dismiss: async () => undefined,
  markRead: async () => undefined,
};

// ---------------------------------------------------------------- mock: one old account to move, for review

const now = () => new Date().toISOString();
const mockState: LegacyStatus = {
  prompt: true,
  match: {
    email: 'you@aurarun.example',
    tier: 'SILVER',
    registeredAt: '2026-06-11 13:54:27',
    alli: '290000',
    usdt: '12.25',
    referralEarned: '7.5',
    questsDone: 42,
    directReferrals: 3,
    movesNow: true,
    freeMembershipDays: 30,
  },
  claimed: null,
  request: null,
};
let nextId = 1;

const mock: LegacyApi = {
  status: () => delay(structuredClone(mockState)),
  claim() {
    if (!mockState.match) return Promise.reject(new Error('There is no old AURA RUN account with your email to move'));
    const { movesNow: _movesNow, ...account } = mockState.match;
    mockState.claimed = { ...account, movedAt: now() };
    mockState.match = null;
    mockState.prompt = false;
    return delay(structuredClone(mockState), 600);
  },
  createRequest(input) {
    if (!input.contact?.trim()) return Promise.reject(new Error('Give a phone number or LINE ID so our team can reach you'));
    mockState.prompt = false;
    mockState.request = {
      id: nextId++, kind: 'manual', status: 'open', oldEmail: input.oldEmail ?? null, oldWallet: input.oldWallet ?? null,
      oldSponsor: input.oldSponsor ?? null, contact: input.contact, details: input.details ?? null, createdAt: now(), updatedAt: now(),
      decisionNote: null, unread: true,
      messages: [
        { id: 1, author: 'system', body: 'Thank you. Our team will look for your old account and may ask you a few questions here to confirm it is yours. We will also email you.', createdAt: now() },
        { id: 2, author: 'staff', body: 'Please send a photo of your ID card to LINE @alliapp, and tell us roughly when you joined AURA RUN.', createdAt: now() },
      ],
    };
    mockState.request.status = 'needs_info';
    return delay(structuredClone(mockState), 600);
  },
  reply(id, body) {
    const r = mockState.request;
    if (!r || r.id !== id) return Promise.reject(new Error('Request not found'));
    r.messages.push({ id: r.messages.length + 1, author: 'member', body, createdAt: now() });
    r.status = 'open';
    return delay(structuredClone(mockState));
  },
  dismiss: async () => {
    mockState.prompt = false;
  },
  markRead: async () => {
    if (mockState.request) mockState.request.unread = false;
  },
};

export const legacyApi: LegacyApi = isMock ? mock : isAllirun ? allirun : none;
