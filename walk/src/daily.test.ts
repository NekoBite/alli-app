import AsyncStorage from '@react-native-async-storage/async-storage';

import { forgetDailySteps, loadDailySteps, setAllDay, startCounting, stopCounting, useDailySteps, useSources } from './daily';
import type { Count, Reading } from './stepCounter';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mockPhone = { available: true, allowed: true, answer: null as null | Promise<void>, listeners: new Set<(count: Count) => void>(), allDay: null as null | boolean, missed: [] as Reading[], begun: 0, record: 0 as number | Error, feel: null as null | ((steps: number, bounce: number) => void) };
jest.mock('./stepCounter', () => ({
  stepCounter: {
    isAvailable: async () => mockPhone.available,
    isAllowed: async () => {
      await mockPhone.answer;
      return mockPhone.allowed;
    },
    listen: (fn: (count: Count) => void) => {
      mockPhone.listeners.add(fn);
      return { remove: () => mockPhone.listeners.delete(fn) };
    },
    keepCounting: (on: boolean) => void (mockPhone.allDay = on),
    takeMissed: () => mockPhone.missed.splice(0),
    feel: (fn: (steps: number, bounce: number) => void) => {
      mockPhone.feel = fn;
      return { remove: () => (mockPhone.feel = null) };
    },
    beginRecord: async () => {
      if (mockPhone.record instanceof Error) throw mockPhone.record;
      mockPhone.begun += 1;
    },
    readRecord: async (periods: number[]) => periods.flatMap((_, i) => (i % 2 ? [] : [i + 2 === periods.length ? (mockPhone.record as number) : 0])),
    forget: () => void Object.assign(mockPhone, { allDay: null, missed: [] }),
  },
}));
const settle = () => new Promise((done) => setTimeout(done, 20));
afterEach(stopCounting);
const phoneCounts = (steps: number) => mockPhone.listeners.forEach((fn) => fn({ steps, boot: 1 }));
const total = () => Object.values(useDailySteps.getState().days).reduce((a, b) => a + b, 0);

beforeEach(async () => {
  forgetDailySteps();
  Object.assign(mockPhone, { available: true, allowed: true, answer: null, begun: 0, record: 0 });
  await AsyncStorage.clear();
});

it('counts by itself, and makes up for the time it was closed', async () => {
  await loadDailySteps([]);
  await startCounting(true);
  phoneCounts(1_000);
  phoneCounts(1_040);
  expect(useDailySteps.getState().status).toBe('counting');
  expect(total()).toBe(40);

  stopCounting();
  await Promise.resolve();
  useDailySteps.setState({ last: null, days: {}, ready: false });
  await loadDailySteps([]);
  expect(total()).toBe(40);
  await startCounting(true);
  phoneCounts(1_900);
  expect(total()).toBe(900);
});

it('listens once, however often it is started', async () => {
  await Promise.all([startCounting(true), startCounting(true)]);
  await startCounting(false);
  expect(mockPhone.listeners.size).toBe(1);
});

it('does not start after it was stopped while the question was open', async () => {
  let answered = () => undefined as void;
  mockPhone.answer = new Promise((done) => (answered = done));
  const starting = startCounting(true);
  stopCounting();
  answered();
  await starting;
  expect(mockPhone.listeners.size).toBe(0);
});

it('says why it does not count', async () => {
  mockPhone.allowed = false;
  await startCounting(true);
  expect(useDailySteps.getState().status).toBe('refused');
  mockPhone.available = false;
  await startCounting(true);
  expect(useDailySteps.getState().status).toBe('no-sensor');
});

it('forgets everything and leaves nothing in storage', async () => {
  await startCounting(true);
  phoneCounts(10);
  phoneCounts(90);
  forgetDailySteps();
  await AsyncStorage.clear();
  phoneCounts(200);
  expect(total()).toBe(0);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('goes on from the walks recorded before it counted by itself', async () => {
  await loadDailySteps([{ id: 'a', startedAt: Date.now(), endedAt: Date.now(), distanceMetres: 0, movingSeconds: 0, steps: 700 }]);
  await startCounting(true);
  phoneCounts(5_000);
  phoneCounts(5_025);
  expect(total()).toBe(725);
});

it('counts on while the app is closed, unless that was turned off', async () => {
  await loadDailySteps([]);
  await startCounting(true);
  expect(mockPhone.allDay).toBe(true);
  stopCounting();
  expect(mockPhone.allDay).toBe(true);

  await startCounting(true);
  await setAllDay(false);
  expect(mockPhone.allDay).toBe(false);
  await loadDailySteps([]);
  await startCounting(true);
  expect(mockPhone.allDay).toBe(false);
  forgetDailySteps();
  expect(mockPhone.allDay).toBe(null);
});

it('does not start counting in the background without the permission', async () => {
  mockPhone.allowed = false;
  await startCounting(true);
  await setAllDay(true);
  expect(mockPhone.allDay).toBe(null);
});

it('adds the days that ended and the restart of the phone while the app was closed', async () => {
  const now = Date.now();
  const hour = 3_600_000;
  await loadDailySteps([]);
  useDailySteps.setState({ last: { steps: 1_000, boot: 1, at: now - 60 * hour }, days: {} });
  mockPhone.missed = [
    { steps: 900, boot: 1, at: now - 61 * hour }, // Known already.
    { steps: 4_000, boot: 1, at: now - 36 * hour },
    { steps: 6_000, boot: 1, at: now - 12 * hour },
  ];
  await startCounting(true);
  expect(total()).toBe(5_000);
  mockPhone.listeners.forEach((fn) => fn({ steps: 250, boot: 2 }));
  expect(total()).toBe(5_250);
  stopCounting();
  await startCounting(true);
  expect(total()).toBe(5_250);
});

it('shows steps as they are felt, and takes what it missed from the phone’s own record', async () => {
  await loadDailySteps([]);
  await startCounting(true);
  await settle();
  expect(mockPhone.begun).toBe(1);
  phoneCounts(1_000);
  mockPhone.feel!(0, 0.24);
  expect(total()).toBe(0);
  expect(useSources.getState().bounce).toBe(0.2);
  mockPhone.feel!(6, 1.5);
  expect(total()).toBe(6);
  phoneCounts(1_006);
  expect(total()).toBe(6);

  // The phone closed the app, and the sensor stood still. Its record went on.
  stopCounting();
  await loadDailySteps([]);
  mockPhone.record = 240;
  await startCounting(true);
  await settle();
  expect(mockPhone.begun).toBe(1);
  expect(total()).toBe(240);
  expect(useSources.getState().record).toBe(240);
});

it('counts without the phone’s record when there is none', async () => {
  mockPhone.record = new Error('SERVICE_MISSING');
  await loadDailySteps([]);
  await startCounting(true);
  await settle();
  phoneCounts(10);
  phoneCounts(30);
  expect(total()).toBe(20);
  expect(useSources.getState().record).toBe('SERVICE_MISSING');
});
