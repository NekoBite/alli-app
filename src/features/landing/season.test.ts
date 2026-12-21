import { currentSeason, easterSunday, seasonOn } from './season';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

describe('the calendar', () => {
  it('works out Easter', () => {
    expect(easterSunday(2026)).toEqual([4, 5]);
    expect(easterSunday(2027)).toEqual([3, 28]);
  });

  // The same cases as the server's test/season.test.js: the two calendars must agree.
  it.each([
    [[2026, 12, 21], 'christmas'], [[2026, 12, 26], 'christmas'],
    [[2026, 12, 27], 'newyear'], [[2027, 1, 1], 'newyear'], [[2027, 1, 5], 'newyear'], [[2027, 1, 6], 'none'],
    [[2027, 2, 14], 'valentines'], [[2027, 2, 21], 'none'],
    [[2026, 2, 13], 'valentines'], [[2026, 2, 14], 'valentines'], [[2026, 2, 15], 'lunarnewyear'], [[2026, 3, 3], 'lunarnewyear'], [[2026, 3, 4], 'none'],
    [[2029, 2, 10], 'valentines'], [[2029, 2, 14], 'lunarnewyear'],
    [[2027, 2, 3], 'lunarnewyear'], [[2027, 2, 6], 'lunarnewyear'], [[2027, 2, 15], 'lunarnewyear'], [[2027, 2, 20], 'lunarnewyear'], [[2040, 2, 20], 'none'],
    [[2027, 3, 21], 'easter'], [[2027, 3, 29], 'easter'], [[2027, 3, 30], 'none'],
    [[2027, 5, 9], 'mothersday'], [[2027, 5, 3], 'mothersday'], [[2027, 5, 10], 'none'],
    [[2027, 6, 20], 'fathersday'], [[2027, 6, 13], 'summer'], [[2027, 7, 15], 'summer'],
    [[2027, 9, 15], 'fall'], [[2027, 10, 17], 'halloween'], [[2027, 10, 31], 'halloween'], [[2027, 11, 1], 'fall'],
    [[2027, 11, 25], 'thanksgiving'], [[2027, 11, 19], 'thanksgiving'], [[2027, 11, 28], 'thanksgiving'], [[2027, 11, 29], 'fall'],
  ] as const)('%j is %s', ([y, m, d], want) => {
    expect(seasonOn(day(y, m, d))).toBe(want);
  });

  it('skips the themes the back office unticked', () => {
    expect(seasonOn(day(2027, 10, 31), ['halloween'])).toBe('fall');
    expect(seasonOn(day(2026, 12, 21), ['christmas'])).toBe('none');
  });
});

describe('currentSeason', () => {
  const now = day(2026, 12, 21);

  it('follows the calendar by default', () => {
    expect(currentSeason({ now, search: '', build: undefined })).toBe('christmas');
    expect(currentSeason({ now, search: '', build: undefined, server: { mode: 'auto', skip: ['christmas'] } })).toBe('none');
  });

  it('obeys the back office over the build and the calendar', () => {
    expect(currentSeason({ now, search: '', build: 'christmas', server: { mode: 'off' } })).toBe('none');
    expect(currentSeason({ now, search: '', build: undefined, server: { mode: 'halloween' } })).toBe('halloween');
  });

  it('lets the build switch the calendar off', () => {
    expect(currentSeason({ now, search: '', build: 'none', server: { mode: 'auto' } })).toBe('none');
  });

  it('lets the address preview any theme', () => {
    expect(currentSeason({ now, search: '?season=easter', build: undefined, server: { mode: 'off' } })).toBe('easter');
    expect(currentSeason({ now, search: '?season=none', build: undefined })).toBe('none');
    expect(currentSeason({ now, search: '?season=diwali', build: undefined })).toBe('christmas');
  });
});
