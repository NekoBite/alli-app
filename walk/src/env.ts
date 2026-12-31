import type * as Member from '../../src/config/env';
import type * as Walk from './env';

/**
 * Stands in for `@/config/env` in ALLI Walk's build: no server, so no addresses, and real sensors unless
 * asked otherwise. Shared code that needs another setting has to get it here too.
 */
export const env: Pick<typeof Member.env, 'demo'> = { demo: false };

export const isWalkEdition: typeof Member.isWalkEdition = true;
export const useMockSensors: typeof Member.useMockSensors = process.env.EXPO_PUBLIC_MOCK_SENSORS === 'on';
/** `steps`: real location and made-up steps, for an iPhone simulator, which has a GPS but no step counter. */
export const useMadeUpSteps = useMockSensors || process.env.EXPO_PUBLIC_MOCK_SENSORS === 'steps';
export const isAllirun: typeof Member.isAllirun = false;
export const isAllirunApp: typeof Member.isAllirunApp = false;
export const isMock: typeof Member.isMock = false;
export const usePreviewData: typeof Member.usePreviewData = false;

/** Fails to compile when the member app's file gets a name this one lacks: shared code would read `undefined`. */
export const complete: Exclude<keyof typeof Member, keyof typeof Walk> extends never ? true : never = true;
