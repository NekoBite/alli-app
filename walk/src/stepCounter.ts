import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { Pedometer } from '@/features/run/pedometer';

import { useMadeUpSteps } from './env';
import { createFeeler } from './feel';

/** `steps` counted since `boot`, a number that changes whenever the count starts again at zero. */
export type Count = { steps: number; boot: number };
export type Reading = Count & { at: number };
/** What can stop the counting on this Android phone (Condition.kt). */
export type Condition = {
  maker: string;
  model: string;
  android: string;
  app: string;
  sensor: string | null;
  serviceSince: number | null;
  unrestricted: boolean;
  restricted: boolean;
  bucket: number;
  notices: boolean;
  recordMissing: number;
  closed: { at: number; reason: number }[];
};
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
  /** Steps felt in the movement of the phone, long before `listen` hears of them, and how strongly it bounces (m/s²). */
  feel?: (onMotion: (steps: number, bounce: number) => void) => { remove: () => void };
  /** The phone's own record of steps, which does not depend on this app. `beginRecord` is called once. */
  beginRecord?: () => Promise<unknown>;
  /** The steps in each period: from, to, from, to. */
  readRecord?: (periods: number[]) => Promise<number[]>;
  condition?: () => Condition;
};

const isAllowed = async (ask: boolean) => (await (ask ? Pedometer.requestPermissionsAsync() : Pedometer.getPermissionsAsync())).granted;

type Native = Required<Pick<Counter, 'keepCounting' | 'takeMissed' | 'forget' | 'beginRecord' | 'readRecord' | 'condition'>> & {
  isAvailable: () => boolean;
  addListener: {
    (event: 'onReading', fn: (count: Count) => void): { remove: () => void };
    (event: 'onMotion', fn: (motion: { readings: number[] }) => void): { remove: () => void };
  };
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
  feel: (onMotion) => {
    const feeler = createFeeler();
    return n.addListener('onMotion', ({ readings }) => onMotion(feeler.feel(readings), feeler.bounce()));
  },
  beginRecord: () => n.beginRecord(),
  readRecord: (periods) => n.readRecord(periods),
  condition: () => n.condition(),
});

/** Anywhere else: the steps taken while the app listens, and on an iPhone also its own record of the last seven days. */
const sinceNow: Counter = {
  isAvailable: () => Pedometer.isAvailableAsync(),
  isAllowed,
  listen: (onCount) => {
    const boot = Date.now();
    return Pedometer.watchStepCount(({ steps }) => onCount({ steps, boot }));
  },
  ...(Platform.OS === 'ios' && {
    readRecord: (periods: number[]) =>
      Promise.all(
        periods.flatMap((from, i) => (i % 2 ? [] : [Pedometer.getStepCountAsync(new Date(from), new Date(periods[i + 1]!)).then((r) => r.steps)])),
      ),
  }),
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

export const stepCounter: Counter = useMadeUpSteps ? madeUp : native ? phone(native) : sinceNow;
