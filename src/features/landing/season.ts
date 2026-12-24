import { Platform } from 'react-native';

/**
 * Seasonal themes for the front page, the sign-in page and the member's home. A theme changes the words (themes.ts) and
 * adds its animated picture (scenes.json, drawn by Scene.tsx); outside every theme the pages are the plain ones.
 *
 * The calendar is the same as the server's `src/services/season.js` (NekoBite/ALLIAPP-Current). Change both together.
 * Here the dates are the visitor's own calendar date.
 *
 * Which theme shows, first match wins:
 * 1. On the web, `?season=<id>` or `?season=none` in the address (a preview, for that visitor only).
 * 2. The back office's choice (Seasonal themes page), sent in /api/public/info: 'off', or a theme's id.
 * 3. `EXPO_PUBLIC_SEASON` at build time: `none` or a theme's id.
 * 4. The calendar, skipping the themes the back office switched off and using the From and To dates it picked.
 */
export const SEASON_IDS = ['newyear', 'christmas', 'valentines', 'lunarnewyear', 'easter', 'mothersday', 'fathersday', 'halloween', 'thanksgiving', 'summer', 'fall', 'spring', 'winter'] as const;
export type ThemeId = (typeof SEASON_IDS)[number];
export type Season = 'none' | ThemeId;

/** Dates the back office picked in place of the calendar's: by theme, then by the year of the occurrence. */
export type SeasonDates = Record<string, Record<string, { from: string; to: string }>>;
/** The texts of a theme the back office can reword. */
export type SeasonText = { greeting: string; headline: string; line: string; message: string };
/** What the server sends: 'auto', 'off' or a theme's id, the themes the calendar skips, and the picked dates and edited texts. */
export type ServerSeason = { mode: string; skip?: string[]; dates?: SeasonDates; messages?: Record<string, Partial<SeasonText>> };

const DAY = 86_400_000;

/** Lunar New Year's Day by year (it has no short formula). Past the table there is no Lunar New Year theme. */
export const LUNAR_NEW_YEAR: Readonly<Record<number, [number, number]>> = {
  2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3],
  2031: [1, 23], 2032: [2, 11], 2033: [1, 31], 2034: [2, 19], 2035: [2, 8], 2036: [1, 28],
};
const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

/** Easter Sunday (Gregorian), as [month, day]. */
export function easterSunday(y: number): [number, number] {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return [Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1];
}

function nthWeekday(y: number, m: number, weekday: number, n: number): number {
  const first = new Date(at(y, m, 1)).getUTCDay();
  return at(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

/** A real 'YYYY-MM-DD' as a UTC timestamp, else null. */
function parseDay(text: unknown): number | null {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const ts = Date.parse(`${text}T00:00:00Z`);
  return Number.isNaN(ts) || new Date(ts).toISOString().slice(0, 10) !== text ? null : ts;
}

/** A picked range for the occurrence of `year`, or null if it is missing or not usable (the server's rules). */
function pickedWindow(range: { from?: string; to?: string } | undefined, year: number): [number, number] | null {
  const from = parseDay(range?.from);
  const to = parseDay(range?.to);
  if (from === null || to === null || to < from || to - from > 365 * DAY) return null;
  const near = (ts: number) => Math.abs(new Date(ts).getUTCFullYear() - year) <= 1;
  return near(from) && near(to) ? [from, to] : null;
}

/** Each theme's first and last day in a year, with the back office's picked dates in place of the calendar's. */
export function seasonWindows(y: number, dates: SeasonDates = {}): Record<ThemeId, [number, number]> {
  const windows = presetWindows(y);
  for (const id of SEASON_IDS) windows[id] = pickedWindow(dates[id]?.[y], y) ?? windows[id];
  return windows;
}

/** The calendar's own dates. New Year and Winter are the ones that start in this year. */
function presetWindows(y: number): Record<ThemeId, [number, number]> {
  const [em, ed] = easterSunday(y);
  const easter = at(y, em, ed);
  const mothers = nthWeekday(y, 5, 0, 2); // second Sunday of May
  const fathers = nthWeekday(y, 6, 0, 3); // third Sunday of June
  const thanks = nthWeekday(y, 11, 4, 4); // fourth Thursday of November
  const lunar = LUNAR_NEW_YEAR[y];
  const lny = lunar ? at(y, lunar[0], lunar[1]) : null;
  return {
    newyear: [at(y, 12, 27), at(y + 1, 1, 5)],
    christmas: [at(y, 12, 1), at(y, 12, 26)],
    valentines: [at(y, 2, 7), at(y, 2, 14)],
    // Three days before, to the Lantern Festival (the 15th day). No dates: a window that never matches.
    lunarnewyear: lny ? [lny - 3 * DAY, lny + 14 * DAY] : [0, -1],
    easter: [easter - 7 * DAY, easter + DAY],
    mothersday: [mothers - 6 * DAY, mothers],
    fathersday: [fathers - 6 * DAY, fathers],
    halloween: [at(y, 10, 17), at(y, 10, 31)],
    thanksgiving: [thanks - 6 * DAY, thanks + 3 * DAY],
    summer: [at(y, 6, 1), at(y, 8, 31)],
    fall: [at(y, 9, 1), at(y, 11, 30)],
    spring: [at(y, 3, 1), at(y, 5, 31)],
    winter: [at(y, 12, 1), at(y + 1, 3, 1) - DAY], // to the last day of February
  };
}

const isTheme = (v: unknown): v is ThemeId => typeof v === 'string' && (SEASON_IDS as readonly string[]).includes(v);

/**
 * The theme a calendar date falls in, skipping `skip` and using the picked `dates`. Lunar New Year wins from its New Year's
 * Day to the 7th day; on the other days Valentine's Day wins its own week.
 */
export function seasonOn(date: Date, skip: readonly string[] = [], dates: SeasonDates = {}): Season {
  const y = date.getFullYear();
  const t = at(y, date.getMonth() + 1, date.getDate());
  // Last year's New Year runs into January, and a picked range may start in the year before its occurrence.
  const years = [y - 1, y, y + 1].map((year) => seasonWindows(year, dates));
  const on = (id: ThemeId) => years.some((w) => t >= w[id][0] && t <= w[id][1]);
  const lunar = LUNAR_NEW_YEAR[y];
  const day = lunar ? at(y, lunar[0], lunar[1]) : null;
  if (!skip.includes('lunarnewyear') && day !== null && t >= day && t <= day + 7 * DAY && on('lunarnewyear')) return 'lunarnewyear';
  for (const id of SEASON_IDS) if (!skip.includes(id) && on(id)) return id;
  return 'none';
}

const pick = (v: string | null | undefined): Season | undefined => {
  const t = v?.trim().toLowerCase();
  if (t === 'none' || t === 'off') return 'none';
  return isTheme(t) ? t : undefined;
};

/** The theme to show now. See the top of this file for the order. */
export function currentSeason({
  now = new Date(),
  search,
  server,
  build = process.env.EXPO_PUBLIC_SEASON,
}: { now?: Date; search?: string; server?: ServerSeason | null; build?: string } = {}): Season {
  const query = search ?? (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.search : '');
  const fromQuery = query ? pick(new URLSearchParams(query).get('season')) : undefined;
  if (fromQuery) return fromQuery;
  const mode = server?.mode;
  if (mode === 'off') return 'none';
  if (isTheme(mode)) return mode;
  return pick(build) ?? seasonOn(now, server?.skip ?? [], server?.dates ?? {});
}
