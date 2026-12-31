import type { GeoPoint } from './types';

export type RoutePoint = Pick<GeoPoint, 'latitude' | 'longitude'>;

/** At most `max` points of a track, evenly spread, always with its two ends. Five decimals is about a metre. */
export function thinTrack(track: readonly RoutePoint[], max = 120): RoutePoint[] {
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const pick =
    track.length <= max
      ? track
      : Array.from({ length: max }, (_, i) => track[Math.round((i * (track.length - 1)) / (max - 1))]!);
  return pick.map((p) => ({ latitude: round(p.latitude), longitude: round(p.longitude) }));
}

export type DrawnRoute = {
  xs: number[];
  ys: number[];
  /** Length of the line up to each point. */
  at: number[];
  total: number;
  d: string;
};

/** The route fitted into a `width` × `height` box, north up. Null when there is nothing to draw. */
export function fitRoute(track: readonly RoutePoint[], width: number, height: number, pad: number): DrawnRoute | null {
  if (track.length < 2) return null;
  const kx = Math.cos((track[0]!.latitude * Math.PI) / 180);
  const lon = track.map((p) => p.longitude * kx);
  const lat = track.map((p) => p.latitude);
  const [x0, x1, y0, y1] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)];
  // A walk on the spot is GPS noise; without a floor it would be blown up to fill the box.
  const floor = 0.0002;
  const scale = Math.min((width - pad * 2) / Math.max(x1 - x0, floor), (height - pad * 2) / Math.max(y1 - y0, floor));
  const ox = (width - (x1 - x0) * scale) / 2;
  const oy = (height - (y1 - y0) * scale) / 2;
  const xs = lon.map((x) => ox + (x - x0) * scale);
  const ys = lat.map((y) => height - (oy + (y - y0) * scale));
  const at = [0];
  for (let i = 1; i < xs.length; i += 1) at.push(at[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!));
  const total = at[at.length - 1]!;
  if (total === 0) return null;
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${ys[i]!.toFixed(1)}`).join('');
  return { xs, ys, at, total, d };
}
