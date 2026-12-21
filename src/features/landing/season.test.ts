import { currentSeason, seasonOn } from './season';

const day = (m: number, d: number) => new Date(2026, m - 1, d, 12);

describe('seasonOn', () => {
  it('is Christmas from 1 to 26 December', () => {
    expect(seasonOn(day(12, 1))).toBe('christmas');
    expect(seasonOn(day(12, 25))).toBe('christmas');
    expect(seasonOn(day(12, 26))).toBe('christmas');
  });

  it('is no season either side', () => {
    expect(seasonOn(day(11, 30))).toBe('none');
    expect(seasonOn(day(12, 27))).toBe('none');
    expect(seasonOn(day(6, 15))).toBe('none');
  });
});

describe('currentSeason', () => {
  it('follows the date with no override', () => {
    expect(currentSeason(day(12, 21), '', undefined)).toBe('christmas');
    expect(currentSeason(day(3, 1), '', undefined)).toBe('none');
  });

  it('lets the build switch a season off, or on', () => {
    expect(currentSeason(day(12, 21), '', 'none')).toBe('none');
    expect(currentSeason(day(3, 1), '', 'christmas')).toBe('christmas');
  });

  it('lets the address override the build and the date', () => {
    expect(currentSeason(day(3, 1), '?season=christmas', 'none')).toBe('christmas');
    expect(currentSeason(day(12, 21), '?season=none', undefined)).toBe('none');
  });

  it('ignores an unknown season', () => {
    expect(currentSeason(day(12, 21), '?season=easter', 'halloween')).toBe('christmas');
  });
});
