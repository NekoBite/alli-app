/**
 * Member-to-member transfers, as the live back end defines them: a member sends USDT from their
 * balance, or ALLI held in the app, to another member by @username or deposit address. There is no
 * fee and no review, and a transfer is final — it cannot be reversed.
 *
 * The methods live on `AccountApi` (`sendTransfer`, `transfers`) because they are `/api/me` calls,
 * like the rest of the custodial balance. What is here is the shared vocabulary and the pure rules
 * both the screen and the mock use, so a typo in a recipient or a too-small amount is caught in one
 * place: the back end checks them again, and its message is shown as it sends it.
 */
import { formatToken, shortAddress } from '@/utils/format';

export type TransferCurrency = 'USDT' | 'ALLI';

/** What one currency may be sent in: the smallest single transfer and the most in 24 h ('0' = no limit). */
export type TransferLimits = {
  /** A decimal string, as the server sends money. */
  min: string;
  /** A decimal string, per 24 h. '0' means no limit. */
  dailyLimit: string;
};

/** The switch and limits `GET /api/me` reports. Absent on a back end from before member transfers. */
export type TransferSettings = {
  /** False while member transfers are switched off (the default): the screen says so and sends nothing. */
  enabled: boolean;
  usdt: TransferLimits;
  alli: TransferLimits;
};

/** What the screen sends to `POST /api/me/transfers`. */
export type TransferInput = {
  /** '@username' or a 0x… deposit address; the back end resolves the member, so no checksum is checked here. */
  to: string;
  currency: TransferCurrency;
  /** A decimal string, never a float: money does not pass through one on its way to the server. */
  amount: string;
  /** At most TRANSFER_NOTE_MAX characters. */
  note?: string;
};

/** A transfer the member sent, as `POST /api/me/transfers` answers. */
export type SentTransfer = {
  id: string;
  currency: TransferCurrency;
  amount: string;
  note: string | null;
  direction: 'out';
  /** '@username', or the deposit address the member sent to. */
  counterpart: string;
  /** The recipient member's username, once the back end has resolved them ('' when it has not). */
  toUsername: string;
  createdAt: string;
  /** True when the server had already handled this attempt's idempotency key. */
  duplicate: boolean;
};

/** One row of `GET /api/me/transfers`: money that came in, or money that went out. */
export type MemberTransfer = {
  id: string;
  currency: TransferCurrency;
  amount: string;
  note: string | null;
  direction: 'in' | 'out';
  /** '@username', or a deposit address. */
  counterpart: string;
  createdAt: string;
};

/** The longest note a transfer may carry. */
export const TRANSFER_NOTE_MAX = 140;

/** A username as the account screen sets one: 3–20 letters, digits or underscore, with an optional @. */
const USERNAME = /^@?[A-Za-z0-9_]{3,20}$/;
/** A BEP-20 address, shape only: the back end does the member lookup, so the checksum is not the gate here. */
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export type TransferRecipient = { kind: 'username'; username: string } | { kind: 'address'; address: string };

/** What the recipient field holds: a member's @username, a deposit address, or nothing usable. */
export function transferRecipient(value: string): TransferRecipient | null {
  const text = value.trim();
  if (ADDRESS.test(text)) return { kind: 'address', address: text };
  // A leading 0x is an address attempt, never a username: a username may start with 0x only behind an @.
  if (/^0[xX]/.test(text)) return null;
  if (USERNAME.test(text)) return { kind: 'username', username: text.replace(/^@/, '') };
  return null;
}

/** The recipient field's error, or null while the field is empty or valid. */
export function transferRecipientError(value: string): string | null {
  const text = value.trim();
  if (!text || transferRecipient(text)) return null;
  // A mistyped address should say so rather than be called a username.
  if (/^0[xX]/.test(text) || /^[0-9a-fA-F]{40}$/.test(text)) return 'Enter a valid BNB Smart Chain (BEP-20) deposit address.';
  return 'Enter a @username or a 0x… deposit address.';
}

/** A transfer amount for a message: "1.00 USDT", "12,500 ALLI". */
export const transferAmountLabel = (amount: string | number, currency: TransferCurrency): string =>
  `${formatToken(Number(amount))} ${currency}`;

/**
 * What is wrong with the amount, or null while it is empty or fit to send. The minimum and the
 * balance are the server's numbers; the back end checks both again and its message wins.
 */
export function transferAmountError(
  amount: string,
  options: { currency: TransferCurrency; min: string; balance: number },
): string | null {
  const text = amount.trim();
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return 'Enter a valid amount.';
  const min = Number(options.min);
  if (Number.isFinite(min) && value < min) {
    return `The minimum transfer is ${transferAmountLabel(options.min, options.currency)}.`;
  }
  if (value > options.balance) {
    return `You have ${transferAmountLabel(options.balance, options.currency)} available.`;
  }
  return null;
}

/** The note's error, or null when it fits (the screen also caps the input at TRANSFER_NOTE_MAX). */
export function transferNoteError(note: string): string | null {
  return note.length > TRANSFER_NOTE_MAX ? `Keep the note to ${TRANSFER_NOTE_MAX} characters or fewer.` : null;
}

/** Whether an address is another member's deposit address, as `GET /api/me/transfers/lookup` answers. */
export type TransferRecipientLookup = {
  /** True when another member owns this deposit address (false for the caller's own). */
  member: boolean;
  /** True when the address is the caller's own deposit address. */
  self: boolean;
  suspended: boolean;
  /** The member's username; null when the address is nobody's. */
  username: string | null;
};

/** What a looked-up address means for the withdraw screen. */
export function addressTarget(lookup: TransferRecipientLookup): 'member' | 'self' | 'external' {
  if (lookup.member && !lookup.self) return 'member';
  if (lookup.self) return 'self';
  return 'external';
}

/** The other member in a transfer, for a label: "@mali_runs", or a shortened address. */
export function transferCounterpart(counterpart: string): string {
  return counterpart.startsWith('@') ? counterpart : shortAddress(counterpart);
}
