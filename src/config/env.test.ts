/**
 * Which server the live (`allirun`) build talks to: the phone app calls https://alliapp.io, the web
 * build stays on its own origin so the session cookie travels.
 */
const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

function load(os: 'ios' | 'android' | 'web', vars: Record<string, string>) {
  Object.assign(process.env, vars);
  let mod: typeof import('./env') | undefined;
  jest.isolateModules(() => {
    // The same react-native instance env.ts is about to read, in this isolated registry.
    const { Platform } = require('react-native') as typeof import('react-native');
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    mod = require('./env');
  });
  return mod!;
}

describe('env for the live ALLI Run back end', () => {
  it('points the phone app at https://alliapp.io', () => {
    for (const os of ['ios', 'android'] as const) {
      const m = load(os, { EXPO_PUBLIC_DATA_SOURCE: 'allirun' });
      expect(m.env.apiUrl).toBe('https://alliapp.io');
      expect(m.isAllirunApp).toBe(true);
    }
  });

  it('lets a phone build be pointed at another server, without a trailing slash', () => {
    const m = load('android', { EXPO_PUBLIC_DATA_SOURCE: 'allirun', EXPO_PUBLIC_API_URL: 'https://staging.example.com/' });
    expect(m.env.apiUrl).toBe('https://staging.example.com');
  });

  it('keeps the web build on its own origin, whatever EXPO_PUBLIC_API_URL says', () => {
    const m = load('web', { EXPO_PUBLIC_DATA_SOURCE: 'allirun', EXPO_PUBLIC_API_URL: 'https://elsewhere.example.com' });
    expect(m.env.apiUrl).toBe('');
    expect(m.isAllirun).toBe(true);
    expect(m.isAllirunApp).toBe(false);
  });

  it('is not the live app in mock mode', () => {
    expect(load('ios', { EXPO_PUBLIC_DATA_SOURCE: 'mock' }).isAllirunApp).toBe(false);
  });
});
