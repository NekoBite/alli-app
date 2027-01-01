import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { kv } from '@/services/storage/kv';
import { dayKey } from '@/utils/time';

import { stepCounter } from './stepCounter';
import { addFelt, addReading, fillFrom, NO_STEPS, readDailySteps, recordPeriods, totals, type DailySteps } from './steps';
import type { SavedWalk } from './walks';

const DAYS = 'alli.walk.days';
const ALL_DAY = 'alli.walk.allDay';
/** The next reading makes up for one that was not saved, so there is no need to write at every step. */
const SAVE_EVERY_MS = 5_000;
const READ_RECORD_EVERY_MS = 30_000;

type Status = 'starting' | 'counting' | 'refused' | 'no-sensor';

/** The steps of each day, counted whenever the app is open and made up for when it was not. */
export const useDailySteps = create<DailySteps & { ready: boolean; status: Status; allDay: boolean }>(() => ({ ...NO_STEPS, ready: false, status: 'starting', allDay: true }));

/**
 * What each source said since the app was opened, for the Step check. `bounce` is how strongly the phone moves now,
 * in tenths of a m/s². `record` is today, or why there is none.
 */
export const useSources = create<{ phone: number; phoneAt: number | null; felt: number; bounce: number; record: number | string | null }>(() => ({ phone: 0, phoneAt: null, felt: 0, bounce: 0, record: null }));

let listener: { remove: () => void } | null = null;
let feeler: { remove: () => void } | null = null;
let recordTimer: ReturnType<typeof setInterval> | null = null;
/** A start that was overtaken by a stop while it waited for the permission gives up. */
let turn = 0;
let savedAt = 0;

/** The first time, the days begin with the steps of the walks recorded before ALLI Walk counted by itself. */
export async function loadDailySteps(walks: readonly SavedWalk[]): Promise<void> {
  const stored = await kv.get<unknown>(DAYS).catch(() => null);
  const allDay = (await kv.get<boolean>(ALL_DAY).catch(() => null)) !== false;
  useDailySteps.setState({ ...(stored ? readDailySteps(stored) : { ...NO_STEPS, days: Object.fromEntries(totals(walks)) }), allDay, ready: true });
}

function save(): void {
  const { last, days, filled, since } = useDailySteps.getState();
  if (!last && !since) return;
  savedAt = Date.now();
  void kv.set<Omit<DailySteps, 'felt'>>(DAYS, { last, days, filled, since }).catch(() => undefined);
}

export async function startCounting(ask: boolean): Promise<void> {
  const mine = (turn += 1);
  silence();
  const is = (status: Status) => mine === turn && useDailySteps.setState({ status });
  try {
    if (!(await stepCounter.isAvailable())) return void is('no-sensor');
    if (!(await stepCounter.isAllowed(ask))) return void is('refused');
    if (mine !== turn) return;
    catchUp();
    listener = stepCounter.listen((count) => {
      const at = Date.now();
      const { last } = useDailySteps.getState();
      useDailySteps.setState((s) => addReading(s, { ...count, at }));
      useSources.setState((s) => ({ phoneAt: at, phone: s.phone + (last?.boot === count.boot ? Math.max(0, count.steps - last.steps) : 0) }));
      if (at - savedAt >= SAVE_EVERY_MS) save();
    });
    is('counting');
    stepCounter.keepCounting?.(useDailySteps.getState().allDay);
    feelSteps(AppState.currentState !== 'background');
    void consultRecord();
    recordTimer = setInterval(() => void (AppState.currentState === 'active' && consultRecord()), READ_RECORD_EVERY_MS);
  } catch {
    is('no-sensor');
  }
}

/** While the app is on the screen, steps show as they are taken. The phone's count follows, and is not added twice. */
function feelSteps(on: boolean): void {
  feeler?.remove();
  feeler = null;
  if (!on || !listener) return;
  feeler =
    stepCounter.feel?.((steps, strength) => {
      const bounce = Math.round(strength * 10) / 10;
      if (bounce !== useSources.getState().bounce) useSources.setState({ bounce });
      if (steps === 0) return;
      useDailySteps.setState((s) => addFelt(s, steps, Date.now()));
      useSources.setState((s) => ({ felt: s.felt + steps }));
    }) ?? null;
}

/** Makes up for steps this app missed, from the record the phone keeps by itself. */
async function consultRecord(): Promise<void> {
  if (!stepCounter.readRecord) return;
  const mine = turn;
  const now = Date.now();
  if (!useDailySteps.getState().since) {
    try {
      await stepCounter.beginRecord?.();
    } catch (error) {
      useSources.setState({ record: String((error as Error)?.message ?? error) });
      return;
    }
    if (mine !== turn) return;
    useDailySteps.setState((s) => ({ since: { at: now, steps: s.days[dayKey(new Date(now))] ?? 0 } }));
    save();
  }
  const periods = recordPeriods(useDailySteps.getState(), now);
  try {
    const steps = await stepCounter.readRecord(periods.flatMap(({ from, to }) => [from, to]));
    if (mine !== turn) return;
    useSources.setState({ record: periods.length > 0 ? (steps.at(-1) ?? 0) : 0 });
    useDailySteps.setState((s) => fillFrom(s, periods.map(({ day }, i) => ({ day, steps: steps[i] ?? 0 }))));
  } catch (error) {
    useSources.setState({ record: String((error as Error)?.message ?? error) });
  }
}

function silence(): void {
  listener?.remove();
  listener = null;
  feelSteps(false);
  if (recordTimer) clearInterval(recordTimer);
  recordTimer = null;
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
  silence();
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
      feelSteps(next === 'active');
      if (next !== 'active') save();
      // Back from the phone's settings, perhaps with the permission given there.
      else if (useDailySteps.getState().status === 'refused') void startCounting(false);
      else if (listener) void consultRecord();
    });
    return () => {
      app.remove();
      stopCounting();
    };
  }, [on]);
}
