import { createFeeler } from './feel';

type Motion = { seconds: number; bounce: number; from?: number; gap?: (step: number) => number; noise?: number; toe?: number; turn?: number };

/**
 * A phone that bounces up and down by `bounce` m/s², fifty readings a second, with `gap` ms between steps. `toe` is a
 * second, smaller bounce in each step when the toes push off, `turn` when in the step it comes.
 */
function moving({ seconds, bounce, from = 0, gap = () => 550, noise = 0.05, toe = 0, turn = 0 }: Motion) {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const readings: number[] = [];
  let steps = 0;
  let began = 0;
  for (let t = 0; t < seconds * 1000; t += 20) {
    if (t - began >= gap(steps)) {
      began += gap(steps);
      steps += 1;
    }
    const angle = (2 * Math.PI * (t - began)) / gap(steps);
    const wave = bounce * (Math.sin(angle) + toe * Math.sin(2 * angle + turn));
    readings.push(from + t, noise * random(), noise * random(), 9.8 + wave + noise * random());
  }
  return { readings, steps };
}

const feelAll = (readings: number[], { feel } = createFeeler()) => {
  let steps = 0;
  for (let i = 0; i < readings.length; i += 40) steps += feel(readings.slice(i, i + 40));
  return steps;
};
const expectNear = (felt: number, steps: number) => {
  expect(felt).toBeGreaterThanOrEqual(steps * 0.9 - 1);
  expect(felt).toBeLessThanOrEqual(steps + 1);
};

it('feels a brisk walk while it happens', () => {
  const walk = moving({ seconds: 20, bounce: 3, gap: () => 500 });
  expectNear(feelAll(walk.readings), walk.steps);
});

it('feels a stroll at home, with the phone held still in both hands', () => {
  for (const bounce of [0.6, 0.8, 1.1]) {
    const walk = moving({ seconds: 20, bounce, gap: () => 700 });
    expectNear(feelAll(walk.readings), walk.steps);
  }
});

it('feels steps that are a little uneven', () => {
  const walk = moving({ seconds: 20, bounce: 1.2, gap: (i) => 600 + (i % 2 ? 60 : -60) });
  expectNear(feelAll(walk.readings), walk.steps);
});

it('counts heel and toe of one step once', () => {
  for (const bounce of [0.7, 1.5, 3]) {
    for (let turn = 0; turn < 6.2; turn += 0.5) {
      const walk = moving({ seconds: 20, bounce, gap: () => 620, toe: 0.4, turn });
      expectNear(feelAll(walk.readings), walk.steps);
    }
  }
});

it('ignores a phone that lies still or trembles in the hand', () => {
  expect(feelAll(moving({ seconds: 60, bounce: 0 }).readings)).toBe(0);
  expect(feelAll(moving({ seconds: 60, bounce: 0, noise: 0.3 }).readings)).toBe(0);
  expect(feelAll(moving({ seconds: 60, bounce: 0.2, gap: () => 300 }).readings)).toBe(0);
});

it('ignores a phone that is only picked up, again and again', () => {
  const feeler = createFeeler();
  for (const from of [0, 20_000, 40_000]) expect(feelAll(moving({ seconds: 1.5, bounce: 3, gap: () => 500, from }).readings, feeler)).toBe(0);
});

it('ignores a hand that moves the phone without a rhythm', () => {
  const gaps = [300, 900, 450, 1300, 350, 1000, 600, 1500, 320, 800];
  expect(feelAll(moving({ seconds: 60, bounce: 1.5, gap: (i) => gaps[i % gaps.length]! }).readings)).toBe(0);
});

it('says how strongly the phone moves', () => {
  const feeler = createFeeler();
  feelAll(moving({ seconds: 5, bounce: 0 }).readings, feeler);
  expect(feeler.bounce()).toBeLessThan(0.2);
  feelAll(moving({ seconds: 5, bounce: 2, from: 5_000 }).readings, feeler);
  expect(feeler.bounce()).toBeGreaterThan(0.8);
});
