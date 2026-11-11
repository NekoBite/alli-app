import { type ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing, themed } from '@/theme';

type Props = {
  children: ReactNode;
  /** Set false for screens that own their own scrolling (e.g. a FlatList). */
  scroll?: boolean;
  /** Extra bottom padding so content clears the tab bar. */
  footerSpace?: number;
  /**
   * A docked action bar under the scroll view (the kit's bottom button bar, above a hairline).
   * It sits outside the scroll so the CTA never moves.
   */
  footer?: ReactNode;
  /** Tab screens: the tab bar already clears the home indicator. */
  inTabs?: boolean;
  /** The kit's plain page: no cards, so the page itself is the white (or dark) sheet. Forms, sign-in. */
  plain?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  style?: ViewStyle;
};

/**
 * Standard screen shell: the kit's page background, safe-area padding, its 24 pt gutter, optional
 * scroll and docked action bar. Screens draw their own header (`ScreenHeader`); the navigators
 * hide theirs.
 */
export function Screen({
  children,
  scroll = true,
  footerSpace = 0,
  footer,
  inTabs,
  plain,
  onRefresh,
  refreshing = false,
  style,
}: Props) {
  const insets = useSafeAreaInsets();
  const bottomInset = inTabs ? 0 : insets.bottom;
  const padding: ViewStyle = {
    paddingTop: insets.top,
    paddingHorizontal: spacing.gutter,
    paddingBottom: (footer ? spacing.lg : bottomInset + spacing.xl) + footerSpace,
  };

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[padding, style]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padding, style]}>{children}</View>
  );

  return (
    <View style={[styles.root, plain && styles.plain]}>
      {body}
      {footer ? <View style={[styles.footer, { paddingBottom: bottomInset + spacing.xl }]}>{footer}</View> : null}
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  plain: { backgroundColor: colors.bgPlain },
  flex: { flex: 1 },
  footer: {
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.actionBar,
    gap: spacing.md,
  },
}));
