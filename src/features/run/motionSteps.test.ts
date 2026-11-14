import { createStepDetector, type MotionReading } from './motionSteps';

const G = 9.80665;

/**
 * Synthetic motion: the phone at rest reads gravity on one axis (held upright), plus a vertical
 * bounce of `amplitude` m/s² at `hz` steps a second, plus some sensor noise.
 */
function walk({ seconds, hz, amplitude, rate = 60, noise = 0.15, start = 0, seed = 1 }: {
  seconds: number; hz: number; amplitude: number; rate?: number; noise?: number; start?: number; seed?: number;
}): MotionReading[] {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const out: MotionReading[] = [];
  for (let i = 0; i < seconds * rate; i++) {
    const t = i / rate;
    const bounce = hz > 0 ? amplitude * Math.sin(2 * Math.PI * hz * t) : 0;
    out.push({ timestamp: start + t * 1000, x: noise * rand(), y: G + bounce + noise * rand(), z: noise * rand() });
  }
  return out;
}

const count = (readings: MotionReading[]) => {
  const d = createStepDetector();
  for (const r of readings) d.push(r);
  return d.steps;
};

describe('motion step detector', () => {
  it('counts walking on the spot: 2 steps a second for 30 s is about 60 steps', () => {
    const steps = count(walk({ seconds: 30, hz: 2, amplitude: 2.5 }));
    expect(steps).toBeGreaterThanOrEqual(56);
    expect(steps).toBeLessThanOrEqual(61);
  });

  it('counts a slow, gentle walk (1.4 steps a second, small bounce)', () => {
    const steps = count(walk({ seconds: 30, hz: 1.4, amplitude: 1.6 }));
    expect(steps).toBeGreaterThanOrEqual(38);
    expect(steps).toBeLessThanOrEqual(43);
  });

  it('counts the same whatever way up the phone is held', () => {
    const upright = walk({ seconds: 20, hz: 2, amplitude: 2.5 });
    const flat = upright.map((r) => ({ ...r, y: r.x, z: r.y }));
    expect(Math.abs(count(flat) - count(upright))).toBeLessThanOrEqual(1);
  });

  it('counts the same at 30 Hz and 120 Hz sensor rates', () => {
    const a = count(walk({ seconds: 20, hz: 2, amplitude: 2.5, rate: 30 }));
    const b = count(walk({ seconds: 20, hz: 2, amplitude: 2.5, rate: 120 }));
    expect(Math.abs(a - b)).toBeLessThanOrEqual(2);
  });

  it('counts nothing while the phone rests on a table, sensor noise and all', () => {
    expect(count(walk({ seconds: 60, hz: 0, amplitude: 0, noise: 0.3 }))).toBe(0);
  });

  it('does not count a single knock or a lone bump', () => {
    const rest = walk({ seconds: 3, hz: 0, amplitude: 0 });
    const knock = rest.map((r) => (r.timestamp >= 1000 && r.timestamp < 1100 ? { ...r, y: r.y + 6 } : r));
    expect(count(knock)).toBe(0);
  });

  it('caps a shake at 4 steps a second', () => {
    const steps = count(walk({ seconds: 10, hz: 8, amplitude: 4 }));
    expect(steps).toBeLessThanOrEqual(41);
  });

  it('ignores readings that are not numbers (a sensor that reports null)', () => {
    const d = createStepDetector();
    d.push({ timestamp: 0, x: NaN, y: NaN, z: NaN });
    for (const r of walk({ seconds: 5, hz: 2, amplitude: 2.5 })) d.push(r);
    expect(d.steps).toBeGreaterThanOrEqual(8);
  });
});
