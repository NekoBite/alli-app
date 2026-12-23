import { create } from 'zustand';

import { orchardApi } from '@/services/api';
import { setRewardDecimals } from '@/utils/format';
import type { Orchard, PickUpResult, Pool, StakeResult, UnstakeResult } from './types';
import { newKey } from './rules';

type OrchardState = {
  orchard?: Orchard;
  loading: boolean;
  /** What a request is in flight on ('stake', 'pick', a stake id), so its button goes quiet. */
  busy?: string;
  error?: string;

  refresh: () => Promise<void>;
  /** `shown` is the pool as the member saw and confirmed it: the server refuses if staff have changed its terms since. */
  stake: (shown: Pick<Pool, 'pool' | 'currency' | 'terms'>, seeds: number) => Promise<StakeResult>;
  unstake: (groveId: string, seeds: number | undefined) => Promise<UnstakeResult>;
  /** One planting (free), or every planting at once (the collect-all fee when more than one has fruit). */
  pickUp: (groveId?: string) => Promise<PickUpResult>;
  /** Morning dew: grows every seed. Returns how many grew. */
  dew: () => Promise<number>;
};

/**
 * Staking and taking out keep their Idempotency-Key until the server answers, so a lost answer followed by a second tap
 * happens once. After every action the orchard is read again: the server's answer is what the screen shows.
 */
export const useOrchardStore = create<OrchardState>((set, get) => {
  const retries = new Map<string, string>();
  const keyFor = (action: string) => {
    const k = retries.get(action) ?? newKey();
    retries.set(action, k);
    return k;
  };

  async function run<T>(action: string, busy: string, fn: (key: string) => Promise<T>): Promise<T> {
    set({ busy, error: undefined });
    try {
      const out = await fn(keyFor(action));
      retries.delete(action);
      await get().refresh();
      return out;
    } catch (error) {
      // A refusal (4xx) is final, so the next tap is a new request. A network failure keeps its key for the retry.
      const status = (error as { status?: number }).status;
      if (status && status < 500) retries.delete(action);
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
        const orchard = await orchardApi.get();
        setRewardDecimals(orchard.rewardDecimals);
        set({ orchard, loading: false, error: undefined });
      } catch (error) {
        set({ loading: false, error: (error as Error).message });
      }
    },
    stake: ({ pool, currency, terms }, seeds) =>
      run(`stake:${pool}:${seeds}`, 'stake', (key) => (currency === 'USDT' ? orchardApi.buyUsdtSeeds(pool, seeds, key, terms) : orchardApi.stake(pool, seeds, key, terms))),
    unstake: (groveId, seeds) => run(`unstake:${groveId}:${seeds ?? 'all'}`, groveId, (key) => orchardApi.unstake(groveId, seeds, key)),
    pickUp: (groveId) => run(`pick:${groveId ?? 'all'}:${Date.now()}`, groveId ? `pick:${groveId}` : 'pick', () => orchardApi.pickUp(groveId)),
    async dew() {
      const r = await orchardApi.morningDew();
      await get().refresh();
      return r.grown;
    },
  };
});
