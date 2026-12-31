import { fitRoute, thinTrack } from './route';

const line = (n: number) => Array.from({ length: n }, (_, i) => ({ latitude: 13.7 + i * 0.0001, longitude: 100.5 + i * 0.0001 }));

describe('thinTrack', () => {
  it('keeps both ends and the limit', () => {
    const track = line(5000);
    const thin = thinTrack(track, 120);
    expect(thin).toHaveLength(120);
    expect(thin[0]).toEqual({ latitude: 13.7, longitude: 100.5 });
    expect(thin[119]!.latitude).toBeCloseTo(track[4999]!.latitude, 5);
  });

  it('leaves a short track whole', () => {
    expect(thinTrack(line(3), 120)).toHaveLength(3);
    expect(thinTrack([], 120)).toEqual([]);
  });
});

describe('fitRoute', () => {
  it('stays inside the box, padding included', () => {
    const r = fitRoute(line(50), 320, 170, 20)!;
    expect(Math.min(...r.xs)).toBeGreaterThanOrEqual(19.9);
    expect(Math.max(...r.xs)).toBeLessThanOrEqual(300.1);
    expect(Math.min(...r.ys)).toBeGreaterThanOrEqual(19.9);
    expect(Math.max(...r.ys)).toBeLessThanOrEqual(150.1);
  });

  it('draws north up', () => {
    const r = fitRoute(line(2), 320, 170, 20)!;
    expect(r.ys[1]!).toBeLessThan(r.ys[0]!);
  });

  it('has nothing to draw for no route, or one that never moved', () => {
    expect(fitRoute([], 320, 170, 20)).toBeNull();
    expect(fitRoute(line(1), 320, 170, 20)).toBeNull();
    expect(fitRoute([line(1)[0]!, line(1)[0]!], 320, 170, 20)).toBeNull();
  });

  it('does not blow a few metres of GPS noise up to fill the box', () => {
    const noise = [{ latitude: 13.7, longitude: 100.5 }, { latitude: 13.70001, longitude: 100.50001 }];
    const r = fitRoute(noise, 320, 170, 20)!;
    expect(r.total).toBeLessThan(20);
  });
});
