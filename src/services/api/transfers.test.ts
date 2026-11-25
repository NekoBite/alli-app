/**
 * Member transfers: the checks the screen makes before it asks the server (recipient, amount, note),
 * and the demo adapter — the only implementation that renders with no backend, so it has to refuse
 * what the live back end refuses.
 */
const mockStore = new Map<string, unknown>();
jest.mock('@/services/storage/kv', () => ({
  KEYS: { runHistory: 'alli.run.history' },
  kv: {
    get: async (k: string) => (mockStore.has(k) ? mockStore.get(k) : null),
    set: async (k: string, v: unknown) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));

// After the mock on purpose: the factory reads `mockStore`, which must exist when kv is first required.
// eslint-disable-next-line import/first
import { accountApi } from './account';
// eslint-disable-next-line import/first
import {
  TRANSFER_NOTE_MAX,
  transferAmountError,
  transferAmountLabel,
  transferCounterpart,
  transferNoteError,
  transferRecipient,
  transferRecipientError,
  addressTarget,
} from './transfers';

const ADDRESS = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';

describe('member transfer recipients', () => {
  it('accepts a @username, with or without the @, and an address by shape alone', () => {
    expect(transferRecipient('@mali_runs')).toEqual({ kind: 'username', username: 'mali_runs' });
    expect(transferRecipient('mali_runs')).toEqual({ kind: 'username', username: 'mali_runs' });
    expect(transferRecipient('User_99')).toEqual({ kind: 'username', username: 'User_99' });
    // A leading 0x is read as an address attempt; behind an @ it is still a username.
    expect(transferRecipient('@0x1234')).toEqual({ kind: 'username', username: '0x1234' });
    expect(transferRecipient('0x1234')).toBeNull();
    // Shape only, no checksum: the back end resolves the member, so a lowercase address is fine.
    expect(transferRecipient(ADDRESS)).toEqual({ kind: 'address', address: ADDRESS });
    expect(transferRecipient(`  ${ADDRESS.toLowerCase()}  `)).toEqual({ kind: 'address', address: ADDRESS.toLowerCase() });
  });

  it('turns a recipient that cannot resolve into a message the field shows', () => {
    expect(transferRecipientError('')).toBeNull();
    expect(transferRecipientError('@mali')).toBeNull();
    expect(transferRecipientError('@ab')).toBe('Enter a @username or a 0x… deposit address.');
    expect(transferRecipientError('mali runs')).toBe('Enter a @username or a 0x… deposit address.');
    expect(transferRecipientError('mali@app')).toBe('Enter a @username or a 0x… deposit address.');
    expect(transferRecipientError('javascript:alert(1)')).toBe('Enter a @username or a 0x… deposit address.');
    expect(transferRecipientError('0x1234')).toBe('Enter a valid BNB Smart Chain (BEP-20) deposit address.');
  });
});

describe('member transfer amounts and notes', () => {
  it('holds the amount to the currency minimum and the available balance', () => {
    const usdt = { currency: 'USDT' as const, min: '1', balance: 42.5 };
    expect(transferAmountError('', usdt)).toBeNull();
    expect(transferAmountError('1', usdt)).toBeNull();
    expect(transferAmountError('0.5', usdt)).toBe('The minimum transfer is 1.00 USDT.');
    expect(transferAmountError('one', usdt)).toBe('Enter a valid amount.');
    expect(transferAmountError('0', usdt)).toBe('Enter a valid amount.');
    expect(transferAmountError('-5', usdt)).toBe('Enter a valid amount.');
    expect(transferAmountError('43', usdt)).toBe('You have 42.50 USDT available.');

    const alli = { currency: 'ALLI' as const, min: '1000', balance: 12_500 };
    expect(transferAmountError('999', alli)).toBe('The minimum transfer is 1,000 ALLI.');
    expect(transferAmountError('1000', alli)).toBeNull();
    expect(transferAmountError('12501', alli)).toBe('You have 12,500 ALLI available.');
  });

  it('labels an amount, the other member and the note for the screen', () => {
    expect(transferAmountLabel('5', 'USDT')).toBe('5.00 USDT');
    expect(transferAmountLabel(12_500, 'ALLI')).toBe('12,500 ALLI');
    expect(transferCounterpart('@mali_runs')).toBe('@mali_runs');
    expect(transferCounterpart(ADDRESS)).toBe('0xAbCd…Ef01');
    expect(transferNoteError('x'.repeat(TRANSFER_NOTE_MAX))).toBeNull();
    expect(transferNoteError('x'.repeat(TRANSFER_NOTE_MAX + 1))).toBe('Keep the note to 140 characters or fewer.');
  });
});

describe('the demo account’s member transfers', () => {
  it('sends USDT to a username, debits the balance and records the transfer', async () => {
    const before = Number((await accountApi.get()).balance);
    const result = await accountApi.sendTransfer(
      { to: '@mali_runs', currency: 'USDT', amount: '2.5', note: 'lunch' },
      'demo-send-1',
    );
    expect(result).toMatchObject({
      currency: 'USDT',
      amount: '2.5',
      note: 'lunch',
      direction: 'out',
      counterpart: '@mali_runs',
      toUsername: 'mali_runs',
      duplicate: false,
    });
    expect(Number((await accountApi.get()).balance)).toBeCloseTo(before - 2.5);

    const [newest] = await accountApi.transfers('USDT');
    expect(newest).toMatchObject({ id: result.id, amount: '2.5', note: 'lunch', direction: 'out', counterpart: '@mali_runs' });
  });

  it('treats a repeated idempotency key as the same attempt, not a second transfer', async () => {
    const first = await accountApi.sendTransfer({ to: 'mali_runs', currency: 'USDT', amount: '1' }, 'demo-send-duplicate');
    const history = await accountApi.transfers('USDT');
    const again = await accountApi.sendTransfer({ to: 'mali_runs', currency: 'USDT', amount: '1' }, 'demo-send-duplicate');
    expect(again).toMatchObject({ id: first.id, duplicate: true });
    expect(await accountApi.transfers('USDT')).toHaveLength(history.length);
  });

  it('sends ALLI held in the app, into the ALLI history only', async () => {
    const result = await accountApi.sendTransfer({ to: '@somchai', currency: 'ALLI', amount: '1000' }, 'demo-send-alli');
    expect(result).toMatchObject({ currency: 'ALLI', counterpart: '@somchai', direction: 'out' });
    expect((await accountApi.transfers('ALLI')).some((t) => t.id === result.id)).toBe(true);
    expect((await accountApi.transfers('USDT')).some((t) => t.id === result.id)).toBe(false);
  });

  it('refuses what the rules refuse, with the message the screen shows verbatim', async () => {
    await expect(
      accountApi.sendTransfer({ to: 'nonsense recipient', currency: 'USDT', amount: '5' }, 'demo-bad-1'),
    ).rejects.toThrow('Enter a @username or a 0x… deposit address.');
    await expect(
      accountApi.sendTransfer({ to: '0x1234', currency: 'USDT', amount: '5' }, 'demo-bad-2'),
    ).rejects.toThrow('Enter a valid BNB Smart Chain (BEP-20) deposit address.');
    await expect(
      accountApi.sendTransfer({ to: '@mali_runs', currency: 'USDT', amount: '0.5' }, 'demo-bad-3'),
    ).rejects.toThrow('The minimum transfer is 1.00 USDT.');
    await expect(
      accountApi.sendTransfer({ to: '@mali_runs', currency: 'ALLI', amount: '999' }, 'demo-bad-4'),
    ).rejects.toThrow('The minimum transfer is 1,000 ALLI.');
    await expect(
      accountApi.sendTransfer({ to: '@mali_runs', currency: 'USDT', amount: '9999' }, 'demo-bad-5'),
    ).rejects.toThrow(/available\.$/);
    await expect(
      accountApi.sendTransfer(
        { to: '@mali_runs', currency: 'USDT', amount: '2', note: 'x'.repeat(TRANSFER_NOTE_MAX + 1) },
        'demo-bad-6',
      ),
    ).rejects.toThrow('Keep the note to 140 characters or fewer.');
  });

  it('lists transfers newest first, across both currencies when none is named', async () => {
    const rows = await accountApi.transfers();
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i += 1) {
      expect(Date.parse(rows[i - 1]!.createdAt)).toBeGreaterThanOrEqual(Date.parse(rows[i]!.createdAt));
    }
    expect(rows.every((t) => t.currency === 'USDT' || t.currency === 'ALLI')).toBe(true);
    expect(rows.some((t) => t.direction === 'in')).toBe(true);
  });
});

describe('addressTarget', () => {
  it('separates another member, your own address, and a stranger', () => {
    expect(addressTarget({ member: true, self: false, suspended: false, username: 'mali' })).toBe('member');
    expect(addressTarget({ member: false, self: true, suspended: false, username: 'me' })).toBe('self');
    expect(addressTarget({ member: false, self: false, suspended: false, username: null })).toBe('external');
  });
});
