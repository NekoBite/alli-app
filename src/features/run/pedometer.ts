/**
 * The step counter a run reads. On a phone it is the OS pedometer (expo-sensors); on the web it is
 * the browser's motion sensor read by `pedometer.web.ts`, which Metro picks for web builds.
 */
import { Pedometer as ExpoPedometer } from 'expo-sensors';

export const Pedometer = ExpoPedometer;
export type StepSubscription = { remove: () => void };

/**
 * Must be called straight from a tap, before anything is awaited: iOS Safari only asks for motion
 * access from a user gesture. Nothing to do on a phone app, where permission is asked as usual.
 */
export function primeStepCounter(): Promise<boolean> {
  return Promise.resolve(true);
}
