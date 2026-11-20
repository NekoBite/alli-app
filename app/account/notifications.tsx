import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Card, Screen, ScreenHeader, Text, Toggle, toast } from '@/components';
import { notificationsApi } from '@/services/api/notifications';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * Account › Notifications: whether ALLI Run emails you about your team, your commissions and announcements. Every
 * notice still shows under the bell. Emails about your own money and sign-in codes always come.
 */
export default function NotificationSettingsScreen() {
  useTheme();
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    notificationsApi.list({ limit: 1 }).then(
      (page) => live && setOn(page.emailNotifications),
      (e: Error) => live && toast(e.message, 'error'),
    );
    return () => {
      live = false;
    };
  }, []);

  const change = (value: boolean) => {
    setOn(value);
    notificationsApi.setEmail(value).then(
      (r) => {
        setOn(r.emailNotifications);
        toast(r.emailNotifications ? 'Emails are on' : 'Emails are off');
      },
      (e: Error) => {
        setOn(!value);
        toast(e.message, 'error');
      },
    );
  };

  return (
    <Screen>
      <ScreenHeader title="Notifications" back />
      <View style={styles.stack}>
        <Card style={styles.row}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Email me too</Text>
            <Text variant="caption" color={colors.textDim}>
              New members in your team, commissions you earn or miss, membership reminders, and announcements from the
              ALLI team.
            </Text>
          </View>
          <Toggle value={!!on} onChange={change} label="Email me too" disabled={on === null} />
        </Card>
        <Text variant="caption" color={colors.textFaint}>
          Everything always shows under the bell in the app. Emails about your deposits, withdrawals and your membership
          purchase, and sign-in codes, are always sent.
        </Text>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 4 },
}));
