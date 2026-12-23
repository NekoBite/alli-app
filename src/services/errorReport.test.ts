/**
 * What the app reports to the back office's Error Logs: its own failures, once each, and nothing from the demo.
 */
const mockRequest = jest.fn<Promise<void>, [string, { body: Record<string, unknown> }]>(async () => undefined);
const mockStore = new Map<string, unknown>();
jest.mock('@/services/api/client', () => {
  class ApiError extends Error {}
  return { ApiError, request: (path: string, options: { body: Record<string, unknown> }) => mockRequest(path, options) };
});
jest.mock('@/services/storage/kv', () => ({
  KEYS: { pendingCrash: 'alli.error.crash' },
  kv: {
    get: async (k: string) => mockStore.get(k) ?? null,
    set: async (k: string, v: unknown) => void mockStore.set(k, v),
    remove: async (k: string) => void mockStore.delete(k),
  },
}));

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  mockRequest.mockClear();
  mockStore.clear();
});

function load(source: 'allirun' | 'mock') {
  process.env.EXPO_PUBLIC_DATA_SOURCE = source;
  let mod: typeof import('./errorReport') | undefined;
  let ApiError: typeof import('./api/client').ApiError | undefined;
  jest.isolateModules(() => {
    mod = require('./errorReport');
    ApiError = require('@/services/api/client').ApiError;
  });
  return { ...mod!, ApiError: ApiError! };
}

describe('error reporting', () => {
  it('sends the message, stack and screen, once per problem', async () => {
    const m = load('allirun');
    m.setErrorScreen('/market/product/[id]');
    await m.reportError(new TypeError('x is undefined'), 'render');
    await m.reportError(new TypeError('x is undefined'), 'render');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    const [path, { body }] = mockRequest.mock.calls[0]!;
    expect(path).toBe('/api/client-errors');
    expect(body).toMatchObject({ message: 'TypeError: x is undefined', kind: 'render', screen: '/market/product/[id]' });
    expect(body.stack).toContain('x is undefined');
  });

  it('stops after ten in one launch', async () => {
    const m = load('allirun');
    for (let i = 0; i < 15; i += 1) await m.reportError(new Error(`problem ${i}`));
    expect(mockRequest).toHaveBeenCalledTimes(10);
  });

  it('leaves out server refusals and a lost signal', async () => {
    const m = load('allirun');
    await m.reportError(new (m.ApiError as unknown as new (s: string) => Error)('Not enough balance'));
    await m.reportError(new TypeError('Network request failed'));
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("leaves out the scripts Facebook's browser adds to the page", async () => {
    const m = load('allirun');
    const error = new Error('Error invoking postMessage: Java object is gone');
    error.stack = `${String(error)}\n    at sendDataToNative (iabjs://navigation_performance_logger_android:1:11722)`;
    await m.reportError(error);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('keeps a crash it could not send', async () => {
    const m = load('allirun');
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    await expect(m.reportError(new Error('fatal'), 'crash')).resolves.toBeUndefined();
    expect(mockStore.get('alli.error.crash')).toMatchObject({ message: 'Error: fatal', kind: 'crash' });
  });

  it('reports nothing from the demo', async () => {
    await load('mock').reportError(new Error('demo'));
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
