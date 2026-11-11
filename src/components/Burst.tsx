import { View } from 'react-native';

import { colors } from '@/theme';
import { Icon, type IconName } from './Icon';

type Props = {
  icon: IconName;
  /** Diameter of the disc; the dots sit in a box 1.5× this wide. */
  size?: number;
  /** `inverse` is the white disc with a green icon, for use on a green banner. */
  inverse?: boolean;
};

/** Positions of the kit's "Dot Confetti": [x, y, diameter], as fractions of the box. */
const DOTS: readonly (readonly [number, number, number])[] = [
  [0.06, 0.2, 0.07],
  [0.2, 0.02, 0.04],
  [0.86, 0.08, 0.09],
  [0.96, 0.42, 0.04],
  [0.9, 0.8, 0.06],
  [0.1, 0.84, 0.05],
  [0.0, 0.56, 0.03],
  [0.72, 0.96, 0.03],
];

/**
 * The kit's success illustration: a brand disc holding an icon, with a scatter of dots around it.
 * It tops the kit's dialogs and success screens, and sits at the left of its promo banner.
 */
export function Burst({ icon, size = 80, inverse }: Props) {
  const box = size * 1.5;
  const disc = inverse ? '#FFFFFF' : colors.primary;
  const ink = inverse ? colors.accent : colors.onPrimary;
  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      {DOTS.map(([x, y, d], i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: x * box,
            top: y * box,
            width: d * box,
            height: d * box,
            borderRadius: d * box,
            backgroundColor: disc,
          }}
        />
      ))}
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: disc, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={Math.round(size * 0.52)} color={ink} />
      </View>
    </View>
  );
}
