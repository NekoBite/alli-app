import { requireOptionalNativeModule } from 'expo';

import { Pedometer } from '@/features/run/pedometer';

import { useMockSensors } from './env';

/** `steps` counted since `boot`, a number that changes whenever the count starts again at zero. */
export type Count = { steps: number; boot: number };
export type Reading = Count & { at: number };
type Counter = {
  isAvailable: () => Promise<boolean>;
  /** `ask`: may show the phone's question. Without it, only whether the answer was yes before. */
  isAllowed: (ask: boolean) => Promise<boolean>;
  listen: (onCount: (count: Count) => void) => { remove: () => void };
  /** Whether to count on while the screen is off or the app is closed. Only Android can. */
  keepCounting?: (on: boolean) => void;
  /** Readings kept while the app was closed, oldest first. */
  takeMissed?: () => Reading[];
  /** Stops counting on, and drops what was kept. */
  forget?: () => void;
};

const isAllowed = async (ask: boolean) => (await (ask ? Pedometer.requestPermissionsAsync() : Pedometer.getPermissionsAsync())).granted;

type Native = Required<Pick<Counter, 'keepCounting' | 'takeMissed' | 'forget'>> & {
  isAvailable: () => boolean;
  addListener: (event: 'onReading', fn: (count: Count) => void) => { remove: () => void };
};
const native = requireOptionalNativeModule<Native>('AlliStepCounter');

/** Android: the phone's count since it was switched on (modules/alli-step-counter). */
const phone = (n: Native): Counter => ({
  isAvailable: async () => n.isAvailable(),
  isAllowed,
  listen: (onCount) => n.addListener('onReading', onCount),
  keepCounting: (on) => n.keepCounting(on),
  takeMissed: () => n.takeMissed(),
  forget: () => n.forget(),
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
