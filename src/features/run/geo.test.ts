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

  it('handles an empty track', () => {
    expect(summarizeTrack([])).toEqual({
      distanceMetres: 0,
      movingSeconds: 0,
      rejectedPoints: 0,
    });
  });
});
