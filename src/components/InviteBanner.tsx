import { router, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Burst } from './Burst';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  subtitle: string;
  href: Href;
  icon?: IconName;
};

/**
 * The kit's promo banner ("Upgrade Plan Now!"), used for Invite & earn at the top of each feature
 * tab: a green block with a white disc, a bold line and a small one.
 */
export function InviteBanner({ title, subtitle, href, icon = 'gift' }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.root, pressed && { opacity: 0.9 }]}
    >
      <Burst icon={icon} size={40} inverse />
      <View style={styles.stack}>
        <Text variant="bodyStrong" color={colors.onPrimary} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="label" color={colors.onPrimary} numberOfLines={1} style={styles.sub}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevronRight" size={20} color={colors.onPrimary} />
    </Pressable>
  );
}

const styles = themed(() => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  stack: { flex: 1 },
  sub: { opacity: 0.85, marginTop: -2 },
}));
