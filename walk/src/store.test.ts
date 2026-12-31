import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadRoute, useWalkStore } from './store';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const session = (id: string, startedAt: number) => ({
  id,
  startedAt,
  endedAt: startedAt + 1000,
  track: Array.from({ length: 3000 }, (_, i) => ({ latitude: 13 + i * 1e-4, longitude: 100, timestamp: startedAt + i })),
  distanceMetres: 500,
  movingSeconds: 300,
  steps: 700,
});

beforeEach(async () => {
  await AsyncStorage.clear();
  useWalkStore.setState({ walks: [], ready: false });
});

it('has the walks and their routes again after the app is restarted', async () => {
  await useWalkStore.getState().save(session('a', 1000));
  await useWalkStore.getState().save(session('b', 2000));
  useWalkStore.setState({ walks: [], ready: false });
  await useWalkStore.getState().load();
  expect(useWalkStore.getState().walks.map((w) => w.id)).toEqual(['b', 'a']);
  expect((await loadRoute('a')).length).toBe(120);
});

it('keeps a walk that is saved twice once', async () => {
  await useWalkStore.getState().save(session('a', 1000));
  await useWalkStore.getState().save(session('a', 1000));
  expect(useWalkStore.getState().walks).toHaveLength(1);
});

it('removes one walk with its route', async () => {
  await useWalkStore.getState().save(session('a', 1000));
  await useWalkStore.getState().save(session('b', 2000));
  await useWalkStore.getState().remove('a');
  expect(useWalkStore.getState().walks.map((w) => w.id)).toEqual(['b']);
  expect(await loadRoute('a')).toEqual([]);
});

it('leaves nothing behind after erasing', async () => {
  await useWalkStore.getState().save(session('a', 1000));
  await AsyncStorage.setItem('alli.run.draft', '{}');
  await useWalkStore.getState().eraseAll();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect(useWalkStore.getState().walks).toEqual([]);
});

it('starts empty instead of crashing on damaged storage', async () => {
  await AsyncStorage.setItem('alli.walk.walks', '{not json');
  await useWalkStore.getState().load();
  expect(useWalkStore.getState()).toMatchObject({ ready: true, walks: [] });
});
