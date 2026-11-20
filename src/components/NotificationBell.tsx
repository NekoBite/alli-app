import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { badgeLabel } from '@/features/notifications/labels';
import { useNotificationStore } from '@/features/notifications/store';
import { colors, fonts, themed } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

/** The bell in the Today header: opens Notifications, with the unread count on a red badge. */
export function NotificationBell() {
  const router = useRouter();
  const unread = useNotificationStore((s) => s.unread);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      onPress={() => router.push('/notifications')}
      hitSlop={6}
      style={styles.button}
    >
      <Icon name="notification" size={22} />
      {unread > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText} color="#FFFFFF">
            {badgeLabel(unread)}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = themed(() => ({
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -5,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 12 },
}));
