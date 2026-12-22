import type { ImageSourcePropType } from 'react-native';

import type { ShoeTier } from '@/features/run/shoes';

/**
 * Every raster image the app ships, in one place so a screen never reaches into `assets/` itself.
 *
 * The medals, level badges, confetti and the Google, Facebook and Visa marks come from the
 * licensed TrackFit UI kit (see assets/images/README.md). They are resized to what the app draws:
 * 288 px covers a 96 pt badge at 3x.
 */

/** Shoe tier medals, matched by look: wood for Leather, silver-blue for Silver, yellow for Gold. */
export const tierMedals: Record<ShoeTier, ImageSourcePropType> = {
  leather: require('../../assets/images/tiers/leather.png'),
  silver: require('../../assets/images/tiers/silver.png'),
  gold: require('../../assets/images/tiers/gold.png'),
};

/** Referral rank badges, level 1 first. */
export const rankBadges: readonly ImageSourcePropType[] = [
  require('../../assets/images/ranks/level-1.png'),
  require('../../assets/images/ranks/level-2.png'),
  require('../../assets/images/ranks/level-3.png'),
  require('../../assets/images/ranks/level-4.png'),
  require('../../assets/images/ranks/level-5.png'),
  require('../../assets/images/ranks/level-6.png'),
  require('../../assets/images/ranks/level-7.png'),
  require('../../assets/images/ranks/level-8.png'),
  require('../../assets/images/ranks/level-9.png'),
  require('../../assets/images/ranks/level-10.png'),
];

export const brandMarks = {
  google: require('../../assets/images/brands/google.png') as ImageSourcePropType,
  facebook: require('../../assets/images/brands/facebook.png') as ImageSourcePropType,
  visa: require('../../assets/images/brands/visa.png') as ImageSourcePropType,
};

export const confetti: ImageSourcePropType = require('../../assets/images/fx/confetti.png');

/**
 * The picture at the top of each membership popup (16:9, no words in it). Null draws a plain brand panel instead: to add
 * the art, put the file in `assets/images/membership/` and `require` it here.
 */
export const membershipArt: Record<'join' | 'expired', ImageSourcePropType | null> = {
  join: require('../../assets/images/membership/join.jpg'),
  expired: null,
};
