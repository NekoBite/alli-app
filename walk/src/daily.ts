import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { kv } from '@/services/storage/kv';

import { stepCounter } from './stepCounter';
import { addReading, NO_STEPS, readDailySteps, totals, type DailySteps } from './steps';
import type { SavedWalk } from './walks';

const DAYS = 'alli.walk.days';
const ALL_DAY = 'alli.walk.allDay';
/** The next reading makes up for one that was not saved, so there is no need to write at every step. */
const SAVE_EVERY_MS = 5_000;

type Status = 'starting' | 'counting' | 'refused' | 'no-sensor';

/** The steps of each day, counted whenever the app is open and made up for when it was not. */
export const useDailySteps = create<DailySteps & { ready: boolean; status: Status; allDay: boolean }>(() => ({ ...NO_STEPS, ready: false, status: 'starting', allDay: true }));

let listener: { remove: () => void } | null = null;
/** A start that was overtaken by a stop while it waited for the permission gives up. */
let turn = 0;
let savedAt = 0;

/** The first time, the days begin with the steps of the walks recorded before ALLI Walk counted by itself. */
export async function loadDailySteps(walks: readonly SavedWalk[]): Promise<void> {
  const stored = await kv.get<unknown>(DAYS).catch(() => null);
  const allDay = (await kv.get<boolean>(ALL_DAY).catch(() => null)) !== false;
  useDailySteps.setState({ ...(stored ? readDailySteps(stored) : { last: null, days: Object.fromEntries(totals(walks)) }), allDay, ready: true });
}

function save(): void {
  const { last, days } = useDailySteps.getState();
  if (!last) return;
  savedAt = Date.now();
  void kv.set<DailySteps>(DAYS, { last, days }).catch(() => undefined);
}

export async function startCounting(ask: boolean): Promise<void> {
  const mine = (turn += 1);
  listener?.remove();
  listener = null;
  const is = (status: Status) => mine === turn && useDailySteps.setState({ status });
  try {
    if (!(await stepCounter.isAvailable())) return void is('no-sensor');
    if (!(await stepCounter.isAllowed(ask))) return void is('refused');
    if (mine !== turn) return;
    catchUp();
    listener = stepCounter.listen((count) => {
      const at = Date.now();
      useDailySteps.setState((s) => addReading(s, { ...count, at }));
      if (at - savedAt >= SAVE_EVERY_MS) save();
    });
    is('counting');
    stepCounter.keepCounting?.(useDailySteps.getState().allDay);
  } catch {
    is('no-sensor');
  }
}

/** Days that ended, and restarts of the phone, while the app was closed. */
function catchUp(): void {
  for (const reading of stepCounter.takeMissed?.() ?? []) {
    useDailySteps.setState((s) => (s.last && reading.at <= s.last.at ? s : addReading(s, reading)));
  }
}

/** Whether steps count while the app is closed, or only while it is open. */
export async function setAllDay(allDay: boolean): Promise<void> {
  useDailySteps.setState({ allDay });
  if (useDailySteps.getState().status === 'counting') stepCounter.keepCounting?.(allDay);
  await kv.set(ALL_DAY, allDay).catch(() => undefined);
}

export function stopCounting(): void {
  turn += 1;
  listener?.remove();
  listener = null;
  save();
}

/** Stops, and forgets every day. Counting begins again at zero. */
export function forgetDailySteps(): void {
  useDailySteps.setState({ ...NO_STEPS, status: 'starting', allDay: true });
  stopCounting();
  stepCounter.forget?.();
}

/** Counts for as long as `on`, with nothing to press. On Android it goes on after the app is closed. */
export function useStepCounting(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    void startCounting(true);
    const app = AppState.addEventListener('change', (next) => {
      if (next !== 'active') save();
      // Back from the phone's settings, perhaps with the permission given there.
      else if (useDailySteps.getState().status === 'refused') void startCounting(false);
    });
    return () => {
      app.remove();
      stopCounting();
    };
  }, [on]);
}
