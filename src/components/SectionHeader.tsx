import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  /** Right-aligned note ("3 left today", "up to 5×"). */
  note?: string;
  actionLabel?: string;
  onAction?: () => void;
  color?: string;
};

/** The kit's small heading over a group, with a note or a link on the right. */
export function SectionHeader({ title, note, actionLabel, onAction, color = colors.textDim }: Props) {
  return (
    <View style={styles.root}>
      <Text variant="captionStrong" color={color} style={styles.title}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8} style={styles.action}>
          <Text variant="captionStrong" color={colors.accent}>
            {actionLabel}
          </Text>
          <Icon name="chevronRight" size={16} color={colors.accent} />
        </Pressable>
      ) : note ? (
        <Text variant="label" color={colors.textFaint}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  title: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
