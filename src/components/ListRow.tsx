import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Icon, type IconName } from './Icon';
import { IconTile } from './IconTile';
import { Text } from './Text';

type Props = {
  /** A kit icon in a round well before the title. */
  icon?: IconName;
  /** A single character in the well, for things with no icon (a token's initial). */
  glyph?: string;
  glyphTone?: 'solid' | 'outline' | 'warn' | 'faint';
  /** A custom leading element instead of the well. */
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  /** Right figure and the small line under it. */
  value?: string;
  valueSub?: string;
  valueColor?: string;
  /** Replaces value/valueSub. */
  right?: ReactNode;
  /** Draws the chevron. Implied by onPress unless `chevron={false}`. */
  chevron?: boolean;
  onPress?: () => void;
  disabled?: boolean;
};

/** Icon well + title/subtitle + a figure on the right: tokens, seeds, minigames, team members. */
export function ListRow({
  icon,
  glyph,
  glyphTone = 'outline',
  leading,
  title,
  subtitle,
  value,
  valueSub,
  valueColor = colors.text,
  right,
  chevron,
  onPress,
  disabled,
}: Props) {
  const showChevron = chevron ?? !!onPress;
  const body = (
    <>
      {leading ?? (icon || glyph ? <IconTile icon={icon} glyph={glyph} size={44} tone={glyphTone} /> : null)}
      <View style={styles.stack}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color={colors.textDim} numberOfLines={2} style={styles.subtitle}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ??
        (value !== undefined ? (
          <View style={styles.value}>
            <Text variant="bodyStrong" color={valueColor}>
              {value}
            </Text>
            {valueSub ? (
              <Text variant="label" color={colors.textFaint}>
                {valueSub}
              </Text>
            ) : null}
          </View>
        ) : null)}
      {showChevron ? <Icon name="chevronRight" size={20} color={colors.textFaint} /> : null}
    </>
  );

  if (!onPress) return <View style={[styles.row, disabled && styles.disabled]}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  stack: { flex: 1 },
  subtitle: { marginTop: -2 },
  value: { alignItems: 'flex-end' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
});
