/**
 * Typed access to EXPO_PUBLIC_* variables. These are inlined into the bundle at
 * build time, so everything here is public — secrets belong on the backend.
 */
import { Platform } from 'react-native';

type Network = 'mainnet' | 'testnet';
type DataSource = 'mock' | 'live' | 'allirun';

function str(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

const network = str(process.env.EXPO_PUBLIC_CHAIN, 'testnet') as Network;
const dataSource = str(process.env.EXPO_PUBLIC_DATA_SOURCE, 'mock') as DataSource;
const mockSensors = str(process.env.EXPO_PUBLIC_MOCK_SENSORS, dataSource === 'mock' ? 'on' : 'off');
const onWeb = Platform.OS === 'web';
/** The live ALLI APP site. The phone app (Android, iPhone) calls it there; the web build is served by it. */
const ALLIRUN_URL = 'https://alliapp.io';

export const env = {
  /**
   * `allirun` talks to the live ALLI APP back end (NekoBite/ALLIAPP-Current).
   * - Web: served by that server, so the base URL is empty (same origin) and the session is its
   *   httpOnly cookie. Never point the web build elsewhere: the cookie would not travel.
   * - Phone: https://alliapp.io (EXPO_PUBLIC_API_URL overrides it, e.g. a staging server), and the
   *   session is a bearer token kept in the keychain (see `services/api/client.ts`).
   */
  apiUrl:
    dataSource === 'allirun'
      ? onWeb
        ? ''
        : str(process.env.EXPO_PUBLIC_API_URL, ALLIRUN_URL).replace(/\/+$/, '')
      : str(process.env.EXPO_PUBLIC_API_URL, 'https://api.trilumi.xyz'),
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
/** True only in ALLI Walk, the store edition, which has its own version of this file (`walk/src/env.ts`). */
export const isWalkEdition: boolean = false;
/**
 * The web build served by the live ALLI APP site. Features that back end does not have yet keep
 * their designed screens behind a "Coming soon" cover (see `src/components/ComingSoon.tsx`).
 */
export const isAllirun = env.dataSource === 'allirun';
/**
 * The live ALLI APP back end from the installed phone app (not the web build). It signs in with a
 * bearer token instead of the cookie, and Google goes through the phone's browser and back to
 * alli://auth. Grep for this before assuming a live-site path that touches `location` works here.
 */
export const isAllirunApp = isAllirun && !onWeb;
/**
 * Sample data for the features a back end does not serve yet. In mock mode that is every feature; on
 * the live ALLI APP site it is the ones shown behind the "Coming soon" cover, so their designed
 * screens still draw, blurred, with nothing in them readable or tappable.
 */
export const usePreviewData = isMock || isAllirun;
export const useMockSensors = env.mockSensors;
