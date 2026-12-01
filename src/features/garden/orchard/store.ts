import { create } from 'zustand';

import { orchardApi } from '@/services/api';
import type { Orchard, PickAllResult, PickResult, PlantResult, SellResult } from './types';
import { newKey } from './rules';

type OrchardState = {
  orchard?: Orchard;
  loading: boolean;
  /** The grove or action a request is in flight on ('all' for pick-all), so its button goes quiet. */
  busy?: string;
  error?: string;

  refresh: () => Promise<void>;
  plantCherries: (trees: number) => Promise<PlantResult>;
  pick: (groveId: string) => Promise<PickResult>;
  pickAll: () => Promise<PickAllResult>;
  sell: (groveId: string) => Promise<SellResult>;
  /** Morning dew: grows every seed. Returns how many grew. */
  dew: () => Promise<number>;
};

/**
 * Planting and selling keep their Idempotency-Key until the server answers, so a lost answer followed by a second tap pays
 * once. A pick takes a fresh key each time: a second pick is a second fruit, which is the member's own money anyway. The
 * server's answer is authoritative: after every action the orchard is read again.
 */
export const useOrchardStore = create<OrchardState>((set, get) => {
  const retries = new Map<string, string>();
  const keyFor = (action: string) => {
    const k = retries.get(action) ?? newKey();
    retries.set(action, k);
    return k;
  };
  const settled = (action: string) => retries.delete(action);

  async function run<T>(action: string, busy: string, fn: (key: string) => Promise<T>): Promise<T> {
    set({ busy, error: undefined });
    try {
      const out = await fn(keyFor(action));
      settled(action);
      await get().refresh();
      return out;
    } catch (error) {
      // A refused request (402, 409…) is final: the next tap is a new one. A network failure keeps its key.
      const status = (error as { status?: number }).status;
      if (status && status < 500) settled(action);
      set({ error: (error as Error).message });
      throw error;
    } finally {
      set({ busy: undefined });
    }
  }

  return {
    loading: false,

    async refresh() {
      set({ loading: true });
      try {
        set({ orchard: await orchardApi.get(), loading: false, error: undefined });
      } catch (error) {
        set({ loading: false, error: (error as Error).message });
      }
    },

    plantCherries: (trees) => run(`plant:${trees}`, 'plant', (key) => orchardApi.plantCherries(trees, key)),
    pick: (groveId) => run(`pick:${groveId}:${Date.now()}`, groveId, (key) => orchardApi.pick(groveId, key)),
    pickAll: () => run(`all:${Date.now()}`, 'all', (key) => orchardApi.pickAll(key)),
    sell: (groveId) => run(`sell:${groveId}`, groveId, (key) => orchardApi.sell(groveId, key)),
    async dew() {
      const r = await orchardApi.morningDew();
      await get().refresh();
      return r.grown;
    },
  };
});
