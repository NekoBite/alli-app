import AsyncStorage from '@react-native-async-storage/async-storage';

import { forgetDailySteps, loadDailySteps, startCounting, stopCounting, useDailySteps } from './daily';
import type { Count } from './stepCounter';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mockPhone = { available: true, allowed: true, answer: null as null | Promise<void>, listeners: new Set<(count: Count) => void>() };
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
  },
}));
const phoneCounts = (steps: number) => mockPhone.listeners.forEach((fn) => fn({ steps, boot: 1 }));
const total = () => Object.values(useDailySteps.getState().days).reduce((a, b) => a + b, 0);

beforeEach(async () => {
  forgetDailySteps();
  Object.assign(mockPhone, { available: true, allowed: true, answer: null });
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
