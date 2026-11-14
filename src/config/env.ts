/**
 * Typed access to EXPO_PUBLIC_* variables. These are inlined into the bundle at
 * build time, so everything here is public — secrets belong on the backend.
 */

type Network = 'mainnet' | 'testnet';
type DataSource = 'mock' | 'live' | 'allirun';

function str(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

const network = str(process.env.EXPO_PUBLIC_CHAIN, 'testnet') as Network;
const dataSource = str(process.env.EXPO_PUBLIC_DATA_SOURCE, 'mock') as DataSource;
const mockSensors = str(process.env.EXPO_PUBLIC_MOCK_SENSORS, dataSource === 'mock' ? 'on' : 'off');

export const env = {
  /**
   * `allirun` talks to the live ALLI Run back end (NekoBite/ALLIAPP-Current) on the same origin, so
   * the base URL is empty and the session is that server's httpOnly cookie, not a bearer token.
   */
  apiUrl: dataSource === 'allirun' ? '' : str(process.env.EXPO_PUBLIC_API_URL, 'https://api.trilumi.xyz'),
  network: network === 'mainnet' ? 'mainnet' : 'testnet',
  rpcUrlOverride: process.env.EXPO_PUBLIC_BSC_RPC_URL?.trim() || undefined,
  alliAddressOverride: process.env.EXPO_PUBLIC_ALLI_ADDRESS?.trim() || undefined,
  /**
   * `mock` runs the whole app off in-memory fixtures — no backend, no chain.
   * That is the default so the scaffold is runnable on day one.
   */
  dataSource: dataSource === 'live' || dataSource === 'allirun' ? dataSource : 'mock',
  /**
   * The investor demo: mock data with a "Demo" ribbon on every screen, so nobody mistakes its
   * balances for real ones.
   */
  demo: str(process.env.EXPO_PUBLIC_DEMO, 'off') === 'on',
  /**
   * Synthesise GPS and pedometer data instead of reading the sensors. Separate
   * from `dataSource` on purpose: real sensors against the mock API is what you
   * want when testing a run on a device before the backend is ready, and one
   * flag for both made that combination unreachable.
   */
  mockSensors: mockSensors !== 'off',
  /**
   * OAuth client ids. Public by nature (they are in every app binary); the
   * matching secrets live on the server, which is where the authorization
   * code is exchanged. A blank id disables that provider's button.
   */
  oauth: {
    google: {
      clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID?.trim() || undefined,
      /** Google native clients redirect to their reversed client id scheme. */
      redirectScheme: process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_SCHEME?.trim() || undefined,
    },
    facebook: { appId: process.env.EXPO_PUBLIC_FACEBOOK_APP_ID?.trim() || undefined },
    x: { clientId: process.env.EXPO_PUBLIC_X_CLIENT_ID?.trim() || undefined },
  },
} as const;

export const isMock = env.dataSource === 'mock';
/**
 * The web build served by the live ALLI Run site. Features that back end does not have yet keep
 * their designed screens behind a "Coming soon" cover (see `src/components/ComingSoon.tsx`).
 */
export const isAllirun = env.dataSource === 'allirun';
/**
 * Sample data for the features a back end does not serve yet. In mock mode that is every feature; on
 * the live ALLI Run site it is the ones shown behind the "Coming soon" cover, so their designed
 * screens still draw, blurred, with nothing in them readable or tappable.
 */
export const usePreviewData = isMock || isAllirun;
export const useMockSensors = env.mockSensors;
