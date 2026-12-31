import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';

import { thinTrack, type RoutePoint } from '@/features/run/route';
import type { RunSession } from '@/features/run/types';
import { kv } from '@/services/storage/kv';

import { forgetDailySteps, useDailySteps } from './daily';
import { history } from './steps';
import { readWalks, toSaved, type SavedWalk } from './walks';

const WALKS = 'alli.walk.walks';
const routeKey = (id: string) => `alli.walk.route.${id}`;

type WalkState = {
  /** False until the saved walks have been read. */
  ready: boolean;
  /** Newest first. */
  walks: SavedWalk[];
  load: () => Promise<void>;
  /** Keeps a finished walk. Throws if the phone could not store it, so the screen can say so. */
  save: (session: RunSession) => Promise<SavedWalk>;
  remove: (id: string) => Promise<void>;
  /** Everything ALLI Walk has stored on this phone, settings included. */
  eraseAll: () => Promise<void>;
};

export const useWalkStore = create<WalkState>((set, get) => ({
  ready: false,
  walks: [],

  async load() {
    const walks = readWalks(await kv.get<unknown>(WALKS).catch(() => null));
    set({ walks: walks.sort((a, b) => b.startedAt - a.startedAt), ready: true });
  },

  async save(session) {
    const walk = toSaved(session);
    const walks = [walk, ...get().walks.filter((w) => w.id !== walk.id)];
    await kv.set(WALKS, walks);
    set({ walks });
    // A walk without its picture is still a walk.
    if (session.track.length > 1) await kv.set(routeKey(walk.id), thinTrack(session.track)).catch(() => undefined);
    return walk;
  },

  async remove(id) {
    const walks = get().walks.filter((w) => w.id !== id);
    await kv.set(WALKS, walks);
    set({ walks });
    await kv.remove(routeKey(id));
  },

  async eraseAll() {
    forgetDailySteps();
    await AsyncStorage.clear();
    set({ walks: [] });
  },
}));

/** Every step there is to show: the recorded walks, and each day's steps outside them. */
export function useHistory(): SavedWalk[] {
  const walks = useWalkStore((s) => s.walks);
  const days = useDailySteps((s) => s.days);
  return useMemo(() => history(walks, days), [walks, days]);
}

export async function loadRoute(id: string): Promise<RoutePoint[]> {
  return (await kv.get<RoutePoint[]>(routeKey(id)).catch(() => null)) ?? [];
}
