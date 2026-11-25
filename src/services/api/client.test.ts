/**
 * The API client on the live ALLI APP back end. The phone app sends its bearer token and says it is
 * the app (so sign-in answers carry a token); the web build sends neither and rides the cookie.
 */
const mockKeychain = new Map<string, string>();
let mockKeychainLocked = false;
jest.mock('@/services/storage/secure', () => ({
  SECURE_KEYS: { session: 'alli.session', wallet: 'alli.wallet.v1' },
  secure: {
    get: async (k: string) => {
      if (mockKeychainLocked) throw new Error('keychain locked');
      return mockKeychain.get(k) ?? null;
    },
    set: async (k: string, v: string) => void mockKeychain.set(k, v),
    remove: async (k: string) => void mockKeychain.delete(k),
  },
}));

const saved = { ...process.env };
type Seen = { url: string; headers: Record<string, string>; credentials?: string };
let seen: Seen[];

function load(os: 'ios' | 'android' | 'web') {
  process.env.EXPO_PUBLIC_DATA_SOURCE = 'allirun';
  let mod: typeof import('./client') | undefined;
  jest.isolateModules(() => {
    const { Platform } = require('react-native') as typeof import('react-native');
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    mod = require('./client');
  });
  return mod!;
}

beforeEach(() => {
  mockKeychain.clear();
  mockKeychainLocked = false;
  seen = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    seen.push({ url, headers: init.headers as Record<string, string>, credentials: init.credentials });
    return { ok: true, status: 200, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
});
afterEach(() => {
  process.env = { ...saved };
});

describe('API client, live ALLI APP back end', () => {
  it('phone app: calls alliapp.io with the stored token, says it is the app, and sends no cookies', async () => {
    mockKeychain.set('alli.session', 'tok-1');
    const c = load('android');
    expect(c.cookieSession).toBe(false);
    await c.request('/api/me');
    expect(seen[0]).toMatchObject({
      url: 'https://alliapp.io/api/me',
      headers: { Authorization: 'Bearer tok-1', 'X-Alli-Client': 'app' },
      credentials: 'omit',
    });
  });

  it('phone app: sign-in calls go without a token but still say they are the app', async () => {
    mockKeychain.set('alli.session', 'old');
    const c = load('ios');
    await c.request('/api/auth/verify', { method: 'POST', body: {}, anonymous: true });
    expect(seen[0]!.headers.Authorization).toBeUndefined();
    expect(seen[0]!.headers['X-Alli-Client']).toBe('app');
  });

  it('phone app: keeps the token in memory, so a run can save steps while the keychain is locked', async () => {
    const c = load('ios');
    await c.rememberSession('tok-2');
    mockKeychainLocked = true;
    await c.request('/api/me/runs/1/checkpoint', { method: 'POST', body: {} });
    expect(seen[0]!.headers.Authorization).toBe('Bearer tok-2');
    expect(await c.hasSession()).toBe(true);

    await c.forgetSession();
    mockKeychainLocked = false;
    expect(mockKeychain.has('alli.session')).toBe(false);
    await c.request('/api/me');
    expect(seen[1]!.headers.Authorization).toBeUndefined();
  });

  it('web build: same origin, the cookie, no token and no app marker', async () => {
    mockKeychain.set('alli.session', 'should-not-be-sent');
    const c = load('web');
    expect(c.cookieSession).toBe(true);
    await c.request('/api/me');
    expect(seen[0]).toMatchObject({ url: '/api/me', credentials: 'same-origin' });
    expect(seen[0]!.headers.Authorization).toBeUndefined();
    expect(seen[0]!.headers['X-Alli-Client']).toBeUndefined();
  });
});
