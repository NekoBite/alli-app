import { requireOptionalNativeModule } from 'expo';

import { Pedometer } from '@/features/run/pedometer';

import { useMockSensors } from './env';

/** `steps` counted since `boot`, a number that changes whenever the count starts again at zero. */
export type Count = { steps: number; boot: number };
type Counter = {
  isAvailable: () => Promise<boolean>;
  /** `ask`: may show the phone's question. Without it, only whether the answer was yes before. */
  isAllowed: (ask: boolean) => Promise<boolean>;
  listen: (onCount: (count: Count) => void) => { remove: () => void };
};

const isAllowed = async (ask: boolean) => (await (ask ? Pedometer.requestPermissionsAsync() : Pedometer.getPermissionsAsync())).granted;

type Native = { isAvailable: () => boolean; addListener: (event: 'onReading', fn: (count: Count) => void) => { remove: () => void } };
const native = requireOptionalNativeModule<Native>('AlliStepCounter');

/** Android: the phone's count since it was switched on (modules/alli-step-counter). */
const phone = (n: Native): Counter => ({
  isAvailable: async () => n.isAvailable(),
  isAllowed,
  listen: (onCount) => n.addListener('onReading', onCount),
});

/** Anywhere else: only the steps taken while the app listens. */
const sinceNow: Counter = {
  isAvailable: () => Pedometer.isAvailableAsync(),
  isAllowed,
  listen: (onCount) => {
    const boot = Date.now();
    return Pedometer.watchStepCount(({ steps }) => onCount({ steps, boot }));
  },
};

/** A brisk made-up walker, to look at the app without walking. */
const madeUp: Counter = {
  isAvailable: async () => true,
  isAllowed: async () => true,
  listen: (onCount) => {
    const boot = Date.now();
    let steps = 0;
    const timer = setInterval(() => onCount({ steps: (steps += 1), boot }), 500);
    return { remove: () => clearInterval(timer) };
  },
};

export const stepCounter: Counter = useMockSensors ? madeUp : native ? phone(native) : sinceNow;
