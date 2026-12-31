import { batteryAdvice, closedBy, mayBeStopped } from './condition';
import type { Condition } from './stepCounter';

jest.mock('./stepCounter', () => ({ stepCounter: {} }));

const phone: Condition = {
  maker: 'Google', model: 'Pixel 9', android: '16', app: '0.4.0', sensor: 'Step', serviceSince: 1, unrestricted: false, restricted: false, bucket: 10, notices: true, recordMissing: 0, closed: [],
};

it('warns on phones that put apps to sleep, until the owner allows it to go on', () => {
  expect(mayBeStopped(phone)).toBe(false);
  expect(mayBeStopped({ ...phone, maker: 'samsung' })).toBe(true);
  expect(mayBeStopped({ ...phone, maker: 'samsung', unrestricted: true })).toBe(false);
  expect(mayBeStopped({ ...phone, unrestricted: true, restricted: true })).toBe(true);
});

it('warns on any phone that has closed the app by itself, not when a person did', () => {
  expect(mayBeStopped({ ...phone, closed: [{ at: 1, reason: 3 }] })).toBe(true);
  expect(mayBeStopped({ ...phone, closed: [{ at: 1, reason: 10 }, { at: 1, reason: 16 }] })).toBe(false);
});

it('says it in words', () => {
  expect(batteryAdvice({ ...phone, maker: 'samsung' })).toMatch(/^Samsung .* Unrestricted\.$/);
  expect(closedBy(10)).toBe('by you');
  expect(closedBy(99)).toBe('by Android (99)');
});
