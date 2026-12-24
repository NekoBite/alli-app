import { type IconName } from '@/components';

import { PICTURES, type Picture } from './scenes';
import { type Season, type SeasonText, type ThemeId } from './season';

/**
 * What each seasonal theme says and shows. The words stay clear of promises: no theme offers a bonus or a reward the
 * system does not pay. The pictures and colours are in scenes.json.
 */

/**
 * The standard texts, the same as the framework's (`SEASON_TEXT` in seasonal-themes `src/season.js`). The back office can
 * reword each one; what it sends wins over these.
 */
export const SEASON_TEXT: Record<ThemeId, SeasonText> = {
  newyear: { greeting: 'Happy New Year', headline: 'New Year. New Stride.', line: 'Start the year on the right foot.', message: 'New year, fresh laces. Here is to twelve months of good miles.' },
  christmas: { greeting: 'Merry Christmas', headline: 'Run Through the Snow.', line: 'Merry Christmas from ALLI.', message: 'May your days be merry, bright and full of happy steps.' },
  valentines: { greeting: "Happy Valentine's Day", headline: 'Run With Heart.', line: 'Bring someone you love along.', message: 'Every step is sweeter side by side. Take someone you love for a walk.' },
  lunarnewyear: { greeting: 'Happy Lunar New Year', headline: 'Lucky Steps Ahead.', line: 'Happy Lunar New Year from ALLI.', message: 'Wishing you health, happiness and a lucky path all year long.' },
  easter: { greeting: 'Happy Easter', headline: 'Hop Into Spring.', line: 'Fresh starts, fresh steps.', message: 'Hop outside, breathe in and enjoy a bright, colourful day.' },
  mothersday: { greeting: "Happy Mother's Day", headline: 'Every Step For Mom.', line: 'Take Mom for a walk today.', message: 'To the one who walked beside us first: thank you, Mom.' },
  fathersday: { greeting: "Happy Father's Day", headline: 'Every Step For Dad.', line: 'Race Dad around the block.', message: 'To the one who taught us to keep going: thank you, Dad.' },
  halloween: { greeting: 'Happy Halloween', headline: 'Run If You Dare.', line: 'Trick or treat? Treat your legs.', message: 'Something is following you. Do not worry, it is only your shadow.' },
  thanksgiving: { greeting: 'Happy Thanksgiving', headline: 'Thankful For Every Step.', line: 'Walk off the feast.', message: 'Grateful for every step, and for everyone who takes them with us.' },
  summer: { greeting: 'Hello Summer', headline: 'Run The Summer.', line: 'Beat the heat: run early.', message: 'Sun up, shades on. Drink some water and chase the sea breeze.' },
  fall: { greeting: 'Hello Autumn', headline: 'Fall Into Stride.', line: 'Crisp air. Fresh miles.', message: 'Golden leaves, cool air and a path that crunches underfoot.' },
  spring: { greeting: 'Hello Spring', headline: 'Bloom With Every Step.', line: 'New season. New path.', message: 'The flowers are out. Step outside and bloom along with them.' },
  winter: { greeting: 'Hello Winter', headline: 'Glow Through The Cold.', line: 'Warm up. Head out.', message: 'Wrap up warm, step into the frost and leave the first footprints.' },
};

/** What the logo wears (drawn in Decor.tsx). */
export type AccessoryName =
  | 'santaHat' | 'partyHat' | 'heart' | 'lantern' | 'bunnyEars' | 'flower' | 'bowTie' | 'sun' | 'mapleLeaf' | 'witchHat' | 'pilgrimHat' | 'butterfly' | 'beanie';

type Look = { icon: IconName; iconColor: string; accessory: AccessoryName; /** A countdown to midnight on 1 January, then "Happy New Year". */ countdown?: boolean };

const LOOKS: Record<ThemeId, Look> = {
  newyear: { icon: 'starFill', iconColor: '#F5C451', accessory: 'partyHat', countdown: true },
  christmas: { icon: 'gift', iconColor: '#E5484D', accessory: 'santaHat' },
  valentines: { icon: 'heart', iconColor: '#F43F5E', accessory: 'heart' },
  lunarnewyear: { icon: 'starFill', iconColor: '#DC2626', accessory: 'lantern' },
  easter: { icon: 'plant', iconColor: '#A78BFA', accessory: 'bunnyEars' },
  mothersday: { icon: 'heart', iconColor: '#EC4899', accessory: 'flower' },
  fathersday: { icon: 'crown', iconColor: '#3B82F6', accessory: 'bowTie' },
  halloween: { icon: 'moon', iconColor: '#F97316', accessory: 'witchHat' },
  thanksgiving: { icon: 'heart', iconColor: '#D97706', accessory: 'pilgrimHat' },
  summer: { icon: 'sun', iconColor: '#F59E0B', accessory: 'sun' },
  fall: { icon: 'wind', iconColor: '#EA580C', accessory: 'mapleLeaf' },
  spring: { icon: 'plant', iconColor: '#22C55E', accessory: 'butterfly' },
  winter: { icon: 'wind', iconColor: '#38BDF8', accessory: 'beanie' },
};

export type SeasonTheme = Look & { id: ThemeId; text: SeasonText; picture: Picture };

/** The theme's look with its texts, the back office's in place of the standard ones. Null outside every theme. */
export function themeFor(season: Season, messages: Record<string, Partial<SeasonText>> = {}): SeasonTheme | null {
  if (season === 'none') return null;
  const text = { ...SEASON_TEXT[season] };
  for (const field of ['greeting', 'headline', 'line', 'message'] as const) {
    const edited = messages[season]?.[field];
    if (typeof edited === 'string' && edited.trim()) text[field] = edited.trim();
  }
  return { ...LOOKS[season], id: season, text, picture: PICTURES[season] };
}

/** The front page's rotating lines, with the theme's own line last. */
export const linesFor = (theme: SeasonTheme | null): readonly string[] => {
  const base = ['Every step counts.', 'Every step pays.', 'Every step glows.'];
  return theme ? [...base, theme.text.line] : base;
};

/** The ALLI shoe that runs along the step counter, dressed for the season; a runner's cap outside one. */
export const SHOE: Record<ThemeId | 'plain', string> = {
  plain: 'shoe-cap', christmas: 'shoe-santa', newyear: 'shoe-party', valentines: 'shoe-heart', lunarnewyear: 'shoe-bun', easter: 'shoe-bunny',
  mothersday: 'shoe-flower', fathersday: 'shoe-cap', halloween: 'shoe-witch', thanksgiving: 'shoe-pilgrim', summer: 'shoe-shades', fall: 'shoe-acorn', spring: 'shoe-flower', winter: 'shoe-beanie',
};
