/**
 * Google sign-in in the phone app: a PKCE pair, the phone's browser to the live server, and back to
 * alli://auth with a one-time code that only this app (holding the verifier) can swap.
 */
import { createHash } from 'node:crypto';

// The adapter's device store needs a native module; nothing here touches it.
jest.mock('@/services/storage/kv', () => ({ KEYS: {}, kv: { get: async () => null, set: async () => undefined, remove: async () => undefined } }));
const mockOpen = jest.fn();
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...a: unknown[]) => mockOpen(...a) }));
const mockExchange = jest.fn();
jest.mock('@/services/api/allirun', () => {
  const actual = jest.requireActual('@/services/api/allirun');
  return { ...actual, exchangeGoogleCode: (...a: unknown[]) => mockExchange(...a) };
});

// eslint-disable-next-line import/first
import { pkcePair, returnParams, signInWithGoogleInApp } from './liveGoogle';

beforeEach(() => {
  mockOpen.mockReset();
  mockExchange.mockReset();
});

describe('Google in the phone app', () => {
  it('makes an RFC 7636 S256 pair the server can check', () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
    expect(pkcePair().verifier).not.toBe(verifier);
  });

  it('reads the return URL', () => {
    expect(returnParams('alli://auth?c=abc_-1&x=a%20b')).toEqual({ c: 'abc_-1', x: 'a b' });
    expect(returnParams('alli://auth')).toEqual({});
  });

  it('opens the server with the challenge and swaps the returned code with the matching verifier', async () => {
    mockOpen.mockResolvedValue({ type: 'success', url: 'alli://auth?c=one-time' });
    mockExchange.mockResolvedValue({ token: 't' });
    const session = await signInWithGoogleInApp('somchai');
    expect(session).toEqual({ token: 't' });

    const [url, returnTo] = mockOpen.mock.calls[0] as [string, string];
    expect(returnTo).toBe('alli://auth');
    expect(url).toMatch(/\/api\/auth\/google\?ref=somchai&app=1&cc=[A-Za-z0-9_-]{43}$/);
    const cc = url.split('cc=')[1];
    const [code, verifier] = mockExchange.mock.calls[0] as [string, string];
    expect(code).toBe('one-time');
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(cc);
  });

  it('closing the browser, or cancelling at Google, is not an error', async () => {
    mockOpen.mockResolvedValue({ type: 'cancel' });
    expect(await signInWithGoogleInApp()).toBeNull();
    mockOpen.mockResolvedValue({ type: 'success', url: 'alli://auth?e=google_cancelled' });
    expect(await signInWithGoogleInApp()).toBeNull();
    expect(mockExchange).not.toHaveBeenCalled();
  });

  it('a refusal from the server shows the same message as on the web', async () => {
    mockOpen.mockResolvedValue({ type: 'success', url: 'alli://auth?e=staff' });
    await expect(signInWithGoogleInApp()).rejects.toThrow('Staff accounts cannot use Google');
    mockOpen.mockResolvedValue({ type: 'success', url: 'alli://auth?e=something_new' });
    await expect(signInWithGoogleInApp()).rejects.toThrow('Google sign-in did not work');
  });
});
