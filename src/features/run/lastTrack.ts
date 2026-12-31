import { thinTrack, type RoutePoint } from './route';
import type { GeoPoint } from './types';

let last: { id: string; track: RoutePoint[] } | null = null;

/** The server's receipt for a run has no route in it, so the phone keeps the last one for the summary to replay. */
export function rememberTrack(id: string, track: readonly GeoPoint[]): void {
  last = { id, track: thinTrack(track) };
}

const NONE: RoutePoint[] = [];
export function trackOf(id: string): RoutePoint[] {
  return last?.id === id ? last.track : NONE;
}
