import { haversine, summarizeTrack } from './geo';
import type { GeoPoint } from './types';

const base = { latitude: 13.7563, longitude: 100.5018, timestamp: 0, accuracy: 5 };

describe('haversine', () => {
  it('measures a known short distance', () => {
    // 0.001 degrees of latitude is ~111 m anywhere on Earth.
    const metres = haversine(base, { ...base, latitude: 13.7573 });
    expect(metres).toBeGreaterThan(105);
    expect(metres).toBeLessThan(118);
  });

  it('returns zero for the same point', () => {
    expect(haversine(base, base)).toBe(0);
  });
});

describe('summarizeTrack', () => {
  /** A steady jog: one fix a second, ~11 m apart => ~11 m/s is too fast, so use 0.0001 deg. */
  function steadyTrack(count: number): GeoPoint[] {
    return Array.from({ length: count }, (_, i) => ({
      latitude: 13.7563 + i * 0.0001,
      longitude: 100.5018,
      timestamp: i * 5000,
      accuracy: 6,
    }));
  }

  it('sums distance and moving time over accepted fixes', () => {
    const stats = summarizeTrack(steadyTrack(11));

    // 10 hops of ~11 m.
    expect(stats.distanceMetres).toBeGreaterThan(105);
    expect(stats.distanceMetres).toBeLessThan(118);
    expect(stats.movingSeconds).toBe(50);
    expect(stats.rejectedPoints).toBe(0);
  });

  it('drops fixes with poor accuracy', () => {
    const points = steadyTrack(5);
    points[2] = { ...points[2]!, accuracy: 120 };

    const stats = summarizeTrack(points);
    expect(stats.rejectedPoints).toBe(1);
  });

  it('drops an implausible jump between fixes', () => {
    const points: GeoPoint[] = [
      { ...base, timestamp: 0 },
      // ~1.1 km away one second later.
      { ...base, latitude: 13.7663, timestamp: 1000 },
    ];

    const stats = summarizeTrack(points);
    expect(stats.distanceMetres).toBe(0);
    expect(stats.rejectedPoints).toBe(1);
  });

  /** The jog of `steadyTrack`, going on `metres` further up and `seconds` later. */
  const after = (track: GeoPoint[], metres: number, seconds: number) =>
    track.map((p) => ({ ...p, latitude: p.latitude + metres / 111_195, timestamp: p.timestamp + seconds * 1000 }));

  it('goes on after a stretch without a signal, and counts it in a straight line', () => {
    // 44 m in 20 s, then 300 m in 100 s unseen (from the last fix), then 44 m in 20 s.
    const track = [...steadyTrack(5), ...after(steadyTrack(5), 44.5 + 300, 120)];

    const stats = summarizeTrack(track);
    expect(stats.distanceMetres).toBeGreaterThan(380);
    expect(stats.distanceMetres).toBeLessThan(396);
    expect(stats.movingSeconds).toBe(140);
    expect(stats.rejectedPoints).toBe(0);
  });

  it('goes on after a ride, without counting it', () => {
    const stats = summarizeTrack([...steadyTrack(5), ...after(steadyTrack(5), 2000, 120)]);
    expect(stats.distanceMetres).toBeGreaterThan(85);
    expect(stats.distanceMetres).toBeLessThan(93);
    expect(stats.movingSeconds).toBe(40);
  });

  it('is not held up by a first fix in the wrong place', () => {
    const stats = summarizeTrack([{ ...base, latitude: 13.9, timestamp: -3000 }, ...steadyTrack(11)]);
    expect(stats.distanceMetres).toBeGreaterThan(105);
    expect(stats.distanceMetres).toBeLessThan(118);
  });

  it('counts nothing for one fix that jumps away and back', () => {
    const track = steadyTrack(11);
    track[5] = { ...track[5]!, longitude: 100.52 };
    const stats = summarizeTrack(track);
    expect(stats.distanceMetres).toBeGreaterThan(105);
    expect(stats.distanceMetres).toBeLessThan(118);
    expect(stats.rejectedPoints).toBe(1);
  });

  it('does not count time spent standing still', () => {
    const points: GeoPoint[] = [
      { ...base, timestamp: 0 },
      // Same spot, 60 s later — below the moving-speed threshold.
      { ...base, timestamp: 60_000 },
    ];

    const stats = summarizeTrack(points);
    expect(stats.movingSeconds).toBe(0);
    expect(stats.distanceMetres).toBe(0);
  });

  /** Fixes `every` seconds, at metres north and east of the start. */
  const fixes = (places: [number, number][], accuracy: number, every = 1): GeoPoint[] =>
    places.map(([north, east], i) => ({
      latitude: base.latitude + north / 111_195,
      longitude: base.longitude + east / (111_195 * Math.cos((base.latitude * Math.PI) / 180)),
      timestamp: i * every * 1000,
      accuracy,
    }));

  it('measures next to nothing indoors, where the GPS jumps about', () => {
    // 14 seconds in a flat: the fixes wander, and twice they leap to the other side of the street and back.
    const wandering = fixes([[0, 0], [9, 4], [3, 12], [45, 60], [48, 52], [6, 9], [2, 3], [11, 1], [-60, 20], [-52, 24], [4, 5], [0, 8], [7, 2], [3, 3], [1, 6]], 22);
    expect(summarizeTrack(wandering).distanceMetres).toBeLessThan(25);
  });

  it('measures a walk in full when the signal is only fair', () => {
    // 200 m north at 1.25 m/s, each fix up to 4 m off.
    const walk = fixes(Array.from({ length: 161 }, (_, i) => [i * 1.25 + 4 * Math.sin(i * 2.1), 4 * Math.cos(i * 1.7)] as [number, number]), 18);
    const stats = summarizeTrack(walk);
    expect(stats.distanceMetres).toBeGreaterThan(175);
    expect(stats.distanceMetres).toBeLessThan(225);
    expect(stats.movingSeconds).toBeGreaterThan(140);
  });

  it('measures a run of 4 m/s whose fixes are a few metres off', () => {
    const run = fixes(Array.from({ length: 101 }, (_, i) => [i * 4 + 2 * Math.sin(i * 2.1), 2 * Math.cos(i * 1.7)] as [number, number]), 6);
    const stats = summarizeTrack(run);
    // Sharp fixes are taken as they are, so their scatter makes the way longer. None of it may be lost.
    expect(stats.distanceMetres).toBeGreaterThan(395);
    expect(stats.distanceMetres).toBeLessThan(480);
  });

  it('handles an empty track', () => {
    expect(summarizeTrack([])).toEqual({
      distanceMetres: 0,
      movingSeconds: 0,
      rejectedPoints: 0,
    });
  });
});
