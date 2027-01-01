import type { GeoPoint } from './types';

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres. */
export function haversine(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Fixes worse than this are dropped — urban canyons produce huge jumps. */
export const MAX_ACCURACY_METRES = 30;

/** A fix this good outdoors is taken as it is. */
const SHARP_METRES = 10;

/** A single hop longer than this between consecutive fixes is GPS drift, not running. */
export const MAX_HOP_METRES = 120;

/** Faster than this is a ride or a GPS that jumps about indoors, not running. */
export const MAX_SPEED_MPS = 7;

/** Below this the runner is standing still; the time counts as a pause. */
export const MIN_MOVING_SPEED_MPS = 0.5;

export type TrackStats = {
  distanceMetres: number;
  movingSeconds: number;
  /** Fixes dropped for poor accuracy or an implausible hop. */
  rejectedPoints: number;
};

/**
 * Reduces a raw track to the numbers the reward math runs on. Filtering happens
 * here — once, in one place — so the live screen and the server-side re-check
 * can agree on what a run was worth.
 */
export function summarizeTrack(track: GeoPoint[]): TrackStats {
  let distanceMetres = 0;
  let movingSeconds = 0;
  let rejectedPoints = 0;
  /** Where measuring has got to. */
  let anchor: GeoPoint | undefined;
  /** The last fix that was believed. It may be later than the anchor, but too close to it to tell them apart. */
  let latest: GeoPoint | undefined;
  /** The last fix that was too far away: drift, or the far end of a stretch without a signal. */
  let stray: GeoPoint | undefined;

  const measureTo = (point: GeoPoint) => {
    const metres = haversine(anchor!, point);
    const seconds = secondsBetween(anchor!, point);
    if (metres / seconds >= MIN_MOVING_SPEED_MPS) {
      distanceMetres += metres;
      movingSeconds += seconds;
    }
    anchor = point;
  };

  for (const point of track) {
    if (point.accuracy !== undefined && point.accuracy > MAX_ACCURACY_METRES) {
      rejectedPoints += 1;
      continue;
    }

    if (!anchor || !latest) {
      anchor = latest = point;
      continue;
    }

    if (secondsBetween(latest, point) <= 0) {
      rejectedPoints += 1;
      continue;
    }

    if (!isOnFoot(latest, point)) {
      if (!stray || !isOnFoot(stray, point)) {
        stray = point;
        rejectedPoints += 1;
        continue;
      }
      // Two fixes in a row agree on the new place, so the runner is there: after a tunnel, or after a first
      // fix that was wrong. Measuring goes on from there; the way between counts if it can have been run.
      if (haversine(latest, stray) / secondsBetween(latest, stray) <= MAX_SPEED_MPS) measureTo(stray);
      else anchor = stray;
      rejectedPoints -= 1;
    }
    stray = undefined;
    latest = point;

    // Closer than the GPS can tell, this may be the same place. Wait until it is surely another one, from the better
    // of the two fixes.
    const unsure = Math.max(anchor.accuracy ?? 0, point.accuracy ?? 0);
    if (unsure > SHARP_METRES && haversine(anchor, point) < unsure) {
      if ((point.accuracy ?? 0) < (anchor.accuracy ?? 0) / 2) anchor = point;
      continue;
    }
    measureTo(point);
  }

  return { distanceMetres, movingSeconds, rejectedPoints };
}

const secondsBetween = (a: GeoPoint, b: GeoPoint) => (b.timestamp - a.timestamp) / 1000;

/** Whether a runner can have come from `a` to `b`, and close enough together to measure. */
function isOnFoot(a: GeoPoint, b: GeoPoint): boolean {
  const metres = haversine(a, b);
  const seconds = secondsBetween(a, b);
  return seconds > 0 && metres <= MAX_HOP_METRES && metres / seconds <= MAX_SPEED_MPS;
}

/** Average speed in m/s over moving time. */
export function averageSpeed(distanceMetres: number, movingSeconds: number): number {
  return movingSeconds > 0 ? distanceMetres / movingSeconds : 0;
}
