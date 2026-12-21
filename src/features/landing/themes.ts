import { type IconName } from '@/components';

import { accessories, type Accessory, type ParticleSpec } from './Decor';
import { type Season } from './season';

/**
 * What each seasonal theme changes on the front page. The words stay clear of promises: no theme offers a bonus or a
 * reward the system does not pay.
 */
export type Theme = {
  /** The pill above the headline. */
  badge: string;
  badgeIcon: IconName;
  /** The icon's colour; the badge's text stays the brand colour. */
  badgeColor?: string;
  /** The headline's first sentence; "Earn The Glow." follows it. */
  lead: string;
  /** The line that changes every few seconds above the headline. */
  rotating: readonly string[];
  particles?: ParticleSpec;
  /** Bulb colours for the string of lights under the top bar. */
  lights?: readonly string[];
  accessory?: Accessory;
  /** A countdown to midnight on 1 January, then "Happy New Year". */
  countdown?: boolean;
};

const BASE = ['Every step counts.', 'Every step pays.', 'Every step glows.'];
const WHITE = '#F4F7FB';

export const THEMES: Record<Season, Theme> = {
  none: { badge: 'Move-to-Earn · BNB Smart Chain', badgeIcon: 'lightning', lead: 'Run The Future.', rotating: BASE },
  christmas: {
    badge: 'Merry Christmas · Move-to-Earn',
    badgeIcon: 'gift',
    badgeColor: '#E5484D',
    lead: 'Run Through the Snow.',
    rotating: [...BASE, 'Merry Christmas from ALLI.'],
    particles: { shape: 'snow', colors: [WHITE], size: [2, 6] },
    lights: ['#E5484D', '#F5C451', '#3FBE7A', WHITE],
    accessory: accessories.santaHat,
  },
  newyear: {
    badge: 'Happy New Year · Move-to-Earn',
    badgeIcon: 'starFill',
    badgeColor: '#F5C451',
    lead: 'New Year. New Stride.',
    rotating: [...BASE, 'Start the year on the right foot.'],
    particles: { shape: ['confetti', 'sparkle'], colors: ['#F5C451', '#E2E8F0', '#A78BFA', '#F472B6', '#38BDF8'], spin: true, size: [6, 12] },
    lights: ['#F5C451', '#E2E8F0'],
    accessory: accessories.partyHat,
    countdown: true,
  },
  valentines: {
    badge: "Happy Valentine's Day · Move-to-Earn",
    badgeIcon: 'heart',
    badgeColor: '#F43F5E',
    lead: 'Run With Heart.',
    rotating: [...BASE, 'Bring someone you love along.'],
    particles: { shape: 'heart', colors: ['#F43F5E', '#FB7185', '#F9A8D4'], rise: true, size: [8, 16] },
    lights: ['#F43F5E', '#F9A8D4'],
    accessory: accessories.heart,
  },
  lunarnewyear: {
    badge: 'Happy Lunar New Year · Move-to-Earn',
    badgeIcon: 'starFill',
    badgeColor: '#DC2626',
    lead: 'Lucky Steps Ahead.',
    rotating: [...BASE, 'Happy Lunar New Year from ALLI.'],
    particles: { shape: ['envelope', 'sparkle'], colors: ['#DC2626', '#F5C451'], spin: true, size: [9, 15] },
    lights: ['#DC2626', '#F5C451'],
    accessory: accessories.lantern,
  },
  easter: {
    badge: 'Happy Easter · Move-to-Earn',
    badgeIcon: 'plant',
    badgeColor: '#A78BFA',
    lead: 'Hop Into Spring.',
    rotating: [...BASE, 'Fresh starts, fresh steps.'],
    particles: { shape: ['egg', 'petal'], colors: ['#F9A8D4', '#A7F3D0', '#FDE68A', '#C4B5FD', '#BAE6FD'], spin: true, size: [9, 15] },
    accessory: accessories.bunnyEars,
  },
  mothersday: {
    badge: "Happy Mother's Day · Move-to-Earn",
    badgeIcon: 'heart',
    badgeColor: '#EC4899',
    lead: 'Every Step For Mom.',
    rotating: [...BASE, 'Take Mom for a walk today.'],
    particles: { shape: 'petal', colors: ['#F9A8D4', '#FBCFE8', '#F472B6'], spin: true, size: [7, 12] },
    accessory: accessories.flower,
  },
  fathersday: {
    badge: "Happy Father's Day · Move-to-Earn",
    badgeIcon: 'crown',
    badgeColor: '#3B82F6',
    lead: 'Every Step For Dad.',
    rotating: [...BASE, 'Race Dad around the block.'],
    particles: { shape: 'sparkle', colors: ['#60A5FA', '#F5C451'], rise: true, size: [7, 12] },
    accessory: accessories.bowTie,
  },
  summer: {
    badge: 'Summer · Move-to-Earn',
    badgeIcon: 'sun',
    badgeColor: '#F59E0B',
    lead: 'Run The Summer.',
    rotating: [...BASE, 'Beat the heat: run early.'],
    particles: { shape: 'sparkle', colors: ['#FCD34D', '#5EEAD4', '#FDBA74'], rise: true, size: [6, 11] },
    accessory: accessories.sun,
  },
  fall: {
    badge: 'Autumn · Move-to-Earn',
    badgeIcon: 'wind',
    badgeColor: '#EA580C',
    lead: 'Fall Into Stride.',
    rotating: [...BASE, 'Crisp air. Fresh miles.'],
    particles: { shape: 'leaf', colors: ['#EA580C', '#D97706', '#B91C1C', '#CA8A04'], spin: true, size: [9, 16] },
    accessory: accessories.mapleLeaf,
  },
  halloween: {
    badge: 'Happy Halloween · Move-to-Earn',
    badgeIcon: 'moon',
    badgeColor: '#F97316',
    lead: 'Run If You Dare.',
    rotating: [...BASE, 'Trick or treat? Treat your legs.'],
    particles: { shape: ['bat', 'bat', 'sparkle'], colors: ['#8B5CF6', '#F97316', '#7C3AED'], size: [16, 28] },
    lights: ['#F97316', '#8B5CF6', '#84CC16'],
    accessory: accessories.witchHat,
  },
  thanksgiving: {
    badge: 'Happy Thanksgiving · Move-to-Earn',
    badgeIcon: 'heart',
    badgeColor: '#D97706',
    lead: 'Thankful For Every Step.',
    rotating: [...BASE, 'Walk off the feast.'],
    particles: { shape: 'leaf', colors: ['#B45309', '#D97706', '#92400E', '#CA8A04'], spin: true, size: [9, 16] },
    accessory: accessories.pilgrimHat,
  },
};

/** On a light page a white particle or bulb vanishes: it turns a cool silver there. */
export const forScheme = (list: readonly string[], dark: boolean) => (dark ? list : list.map((c) => (c === WHITE || c === '#E2E8F0' ? '#A9BCD0' : c)));
