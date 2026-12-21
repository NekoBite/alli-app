import { Platform } from 'react-native';

/**
 * Holiday seasons for the front page. A season changes the hero's headline and adds its decoration; outside every
 * season the page is the plain one. Seasons run on the visitor's own calendar date.
 *
 * Switching:
 * - By date, from the table below.
 * - At build time, `EXPO_PUBLIC_SEASON=none` (or a season's id) overrides the date, as a kill switch.
 * - On the web, `?season=christmas` or `?season=none` in the address overrides both, to preview a season.
 */
export type Season = 'none' | 'christmas';

type Range = { id: Exclude<Season, 'none'>; from: [month: number, day: number]; to: [month: number, day: number] };

/** Months are 1–12. A range may not cross the new year. */
export const SEASONS: readonly Range[] = [{ id: 'christmas', from: [12, 1], to: [12, 26] }];

const IDS: readonly Season[] = ['none', ...SEASONS.map((s) => s.id)];

const asSeason = (v: string | null | undefined): Season | undefined => {
  const t = v?.trim().toLowerCase();
  return t && (IDS as readonly string[]).includes(t) ? (t as Season) : undefined;
};

/** The season a calendar date falls in, by the table alone. */
export function seasonOn(date: Date): Season {
  const md = (date.getMonth() + 1) * 100 + date.getDate();
  const hit = SEASONS.find((s) => md >= s.from[0] * 100 + s.from[1] && md <= s.to[0] * 100 + s.to[1]);
  return hit ? hit.id : 'none';
}

/** The season to show now: the address override (web), then the build override, then the date. */
export function currentSeason(now: Date = new Date(), search?: string, build: string | undefined = process.env.EXPO_PUBLIC_SEASON): Season {
  const query = search ?? (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.search : '');
  const fromQuery = query ? asSeason(new URLSearchParams(query).get('season')) : undefined;
  return fromQuery ?? asSeason(build) ?? seasonOn(now);
}

/** The words that change with the season. */
export const seasonCopy: Record<Season, { badge: string; lead: string; rotating: readonly string[] }> = {
  none: {
    badge: 'Move-to-Earn · BNB Smart Chain',
    lead: 'Run The Future.',
    rotating: ['Every step counts.', 'Every step pays.', 'Every step glows.'],
  },
  christmas: {
    badge: 'Merry Christmas · Move-to-Earn',
    lead: 'Run Through the Snow.',
    rotating: ['Every step counts.', 'Every step pays.', 'Every step glows.', 'Merry Christmas from ALLI.'],
  },
};
