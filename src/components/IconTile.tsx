import { View, type ViewStyle } from 'react-native';

import { colors, fonts } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Tone = 'solid' | 'outline' | 'warn' | 'faint';

type Props = {
  /** A kit icon. Preferred. */
  icon?: IconName;
  /** A single character, for things that have no icon: a token's initial, a seed's first letter. */
  glyph?: string;
  size?: number;
  /**
   * `outline` is the soft green well with a green icon (list rows); `solid` the filled green one
   * (calls to action); `warn` the amber variant; `faint` the grey one for inactive rows.
   */
  tone?: Tone;
  style?: ViewStyle;
};

/** Signs the old letter tiles used as icons, so call sites that still pass one get the real icon. */
const SIGNS: Record<string, IconName> = {
  '+': 'plus',
  '−': 'minus',
  '✓': 'check',
  '↑': 'arrowUp',
  '↓': 'arrowDown',
  '⇄': 'swap',
  '?': 'search',
  '·': 'document',
  '∅': 'cart',
};

/** The round icon well the kit puts before a row or at the top of a dialog. */
export function IconTile({ icon, glyph, size = 40, tone = 'outline', style }: Props) {
  const fill =
    tone === 'solid' ? colors.primary : tone === 'warn' ? colors.warnFill : tone === 'faint' ? colors.track : colors.primarySoft;
  const ink =
    tone === 'solid' ? colors.onPrimary : tone === 'warn' ? colors.warn : tone === 'faint' ? colors.textFaint : colors.accent;
  const name = icon ?? (glyph ? SIGNS[glyph] : undefined);
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}
    >
      {name ? (
        <Icon name={name} size={Math.round(size * 0.5)} color={ink} />
      ) : (
        <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.42, lineHeight: size * 0.56 }} color={ink}>
          {glyph}
        </Text>
      )}
    </View>
  );
}
