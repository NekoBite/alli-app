import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Button, EmptyState, IconTile, Screen, ScreenHeader, Text, toast } from '@/components';
import { noticeRoute } from '@/features/auth/onboardingStep';
import { useAuthStore } from '@/features/auth/store';
import { isAppPath, noticeIcon, timeAgo } from '@/features/notifications/labels';
import { useNotificationStore } from '@/features/notifications/store';
import { notificationsApi, type Notice } from '@/services/api/notifications';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

/**
 * Notifications: the bell's list, newest first. Your team, commissions, deposits and withdrawals, your membership,
 * your old AURA RUN account, and announcements from the ALLI team. Tapping one marks it read and opens its screen.
 */
export default function NotificationsScreen() {
  useTheme();
  const router = useRouter();
  const needsLegacy = useAuthStore((s) => s.needsLegacy);
  const setUnread = useNotificationStore((s) => s.setUnread);
  const [items, setItems] = useState<Notice[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    return notificationsApi.list().then(
      (page) => {
        setItems(page.items);
        setNext(page.nextBefore);
        setUnread(page.unread);
        setError(null);
        setLoading(false);
      },
      (e: Error) => {
        setError(e.message);
        setLoading(false);
      },
    );
  }, [setUnread]);

  useEffect(() => {
    let live = true;
    notificationsApi.list().then(
      (page) => {
        if (!live) return;
        setItems(page.items);
        setNext(page.nextBefore);
        setUnread(page.unread);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [setUnread]);

  const more = () => {
    if (!next) return;
    notificationsApi.list({ before: next }).then(
      (page) => {
        setItems((cur) => [...(cur ?? []), ...page.items]);
        setNext(page.nextBefore);
      },
      (e: Error) => toast(e.message, 'error'),
    );
  };

  const markAll = () => {
    notificationsApi.markRead().then(
      (r) => {
        setUnread(r.unread);
        setItems((cur) => cur?.map((n) => ({ ...n, read: true })) ?? cur);
      },
      (e: Error) => toast(e.message, 'error'),
    );
  };

  const open = (n: Notice) => {
    if (!n.read) {
      setItems((cur) => cur?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? cur);
      notificationsApi.markRead([n.id]).then((r) => setUnread(r.unread), () => undefined);
    }
    if (n.link && isAppPath(n.link)) router.push(noticeRoute(n.link, needsLegacy) as never);
    else if (n.link?.startsWith('https://')) void Linking.openURL(n.link);
  };

  const anyUnread = !!items?.some((n) => !n.read);

  return (
    <Screen onRefresh={() => void load()} refreshing={loading}>
      <ScreenHeader
        title="Notifications"
        back
        right={
          anyUnread ? (
            <Pressable accessibilityRole="button" onPress={markAll} hitSlop={8}>
              <Text variant="captionStrong" color={colors.accent}>
                Mark all read
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      {error && !items ? (
        <EmptyState title="Could not load your notifications" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : items && items.length === 0 ? (
        <EmptyState
          icon="notification"
          title="Nothing yet"
          body="News about your team, your commissions, deposits and withdrawals, and announcements from the ALLI team show here."
        />
      ) : (
        <View style={styles.list}>
          {(items ?? []).map((n) => {
            const look = noticeIcon(n.kind);
            return (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                accessibilityLabel={`${n.read ? '' : 'Unread. '}${n.title}`}
                onPress={() => open(n)}
                style={({ pressed }) => [styles.item, !n.read && styles.unread, pressed && { opacity: 0.7 }]}
              >
                <IconTile icon={look.icon} tone={look.tone} size={40} />
                <View style={styles.text}>
                  <View style={styles.titleRow}>
                    <Text variant="bodyStrong" style={styles.flex} numberOfLines={2}>
                      {n.title}
                    </Text>
                    <Text variant="caption" color={colors.textFaint}>
                      {timeAgo(n.createdAt)}
                    </Text>
                  </View>
                  <Text variant="caption" color={colors.textDim}>
                    {n.body}
                  </Text>
                </View>
                {!n.read ? <View style={styles.dot} /> : null}
              </Pressable>
            );
          })}
          {next ? <Button label="Show older" variant="outline" onPress={more} /> : null}
          <Pressable accessibilityRole="button" onPress={() => router.push('/account/notifications')} style={styles.settings}>
            <Text variant="caption" color={colors.textFaint} center>
              Email settings: Account → Notifications
            </Text>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}

const styles = themed(() => ({
  list: { gap: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  unread: { backgroundColor: colors.primarySoft },
  text: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 },
  settings: { paddingVertical: spacing.md },
}));
