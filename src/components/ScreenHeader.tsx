import { router } from 'expo-router';
import { createContext, type ReactNode, useContext } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { goBack } from '@/utils/back';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Text } from './Text';

/** The 28 pt ALLI mark on the tabs: their layout puts in the one that wears the season's hat. */
export const HeaderMark = createContext<ReactNode>(<Logo size={28} />);

type Props = {
  /** A short line over the title: a greeting, a date, a rate. */
  eyebrow?: string;
  title: string;
  /** Right-hand slot: avatar, a status tag, a cart count. */
  right?: ReactNode;
  /**
   * Pushed screens get the back arrow. Pass a function to override where back goes (a flow that
   * should not return to the previous step). Without it the ALLI mark sits in its place, as the
   * kit does on its tab screens.
   */
  back?: boolean | (() => void);
  /** Lines the title may wrap to before it is cut off (1 by default; Home's greeting takes 2). */
  titleLines?: number;
};

/**
 * The kit's navbar, drawn in the content: a 28 pt arrow or the mark, the title in 24 pt bold, and
 * a slot on the right.
 */
export function ScreenHeader({ eyebrow, title, right, back, titleLines = 1 }: Props) {
  const mark = useContext(HeaderMark);
  const onBack = typeof back === 'function' ? back : () => goBack(router);
  return (
    <View style={styles.root}>
      {back ? <BackButton onPress={onBack} /> : mark}
      <View style={styles.stack}>
        {eyebrow ? (
          <Text variant="label" color={colors.textFaint} numberOfLines={1} style={styles.eyebrow}>
            {eyebrow}
          </Text>
        ) : null}
        <Text variant="title" numberOfLines={titleLines} style={eyebrow || titleLines > 1 ? styles.titleTight : undefined}>
          {title}
        </Text>
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

export function BackButton({ onPress, color }: { onPress: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      <Icon name="back" size={28} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 72,
    paddingVertical: spacing.md,
  },
  stack: { flex: 1 },
  eyebrow: { marginBottom: -4 },
  titleTight: { lineHeight: 32 },
  right: { alignItems: 'flex-end' },
});
