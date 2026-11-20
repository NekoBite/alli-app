import { useRouter, type Href } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Avatar,
  BottomSheet,
  Button,
  Card,
  Icon,
  InviteBanner,
  RankBadge,
  Screen,
  ScreenHeader,
  Text,
  type IconName,
} from '@/components';
import { useAuthStore } from '@/features/auth/store';
import { legacySummary } from '@/features/legacy/labels';
import { initialsFor } from '@/features/profile/menu';
import { rankForTeamSize } from '@/features/referrals/rank';
import { useReferralStore } from '@/features/referrals/store';
import { THEME_OPTIONS, useSettingsStore } from '@/features/settings/store';
import { legacyApi, type LegacyStatus } from '@/services/api/legacy';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatMoney } from '@/utils/format';

type Link = { icon: IconName; label: string; href: Href; value?: string };

/**
 * Account, after the kit's Account & settings: the invite banner, the rank, then grouped links
 * and sign-out. It replaces the pop-up menu the avatar used to open.
 */
export default function AccountScreen() {
  useTheme();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const hub = useReferralStore((s) => s.hub);
  const refreshHub = useReferralStore((s) => s.refreshHub);
  const themePreference = useSettingsStore((s) => s.themePreference);
  const [confirm, setConfirm] = useState(false);
  const [legacy, setLegacy] = useState<LegacyStatus | null>(null);

  useEffect(() => {
    void refreshHub();
    legacyApi.status().then(setLegacy, () => undefined);
  }, [refreshHub]);

  const largestTeam = Math.max(0, ...(hub?.programs ?? []).map((p) => p.teamSize));
  const rank = rankForTeamSize(largestTeam);
  const themeLabel = THEME_OPTIONS.find((o) => o.value === themePreference)?.label;

  const groups: Link[][] = [
    [
      { icon: 'dollar', label: 'USDT balance', href: '/account/balance' },
      { icon: 'profile', label: 'Username', href: '/account/username', value: user?.username ?? 'Choose' },
      { icon: 'password', label: 'Password', href: '/account/password', value: user?.hasPassword ? 'Set' : 'Not set' },
      { icon: 'refresh', label: 'Old AURA RUN account', href: '/account/legacy', value: legacySummary(legacy) },
      { icon: 'notification', label: 'Notifications', href: '/account/notifications' },
    ],
    [
      { icon: 'report', label: 'Report', href: '/run/report' },
      { icon: 'history', label: 'History', href: '/run/history' },
    ],
    [
      { icon: 'ticketStar', label: 'Run credits', href: '/run/credits' },
      { icon: 'star', label: 'Exchange stars', href: '/run/stars' },
      { icon: 'users', label: 'Referral programs', href: '/referrals' },
      { icon: 'creditCard', label: 'ALLI Card', href: '/wallet/card' },
      { icon: 'show', label: 'App appearance', href: '/account/appearance', value: themeLabel },
    ],
  ];

  return (
    <Screen>
      <ScreenHeader title="Account" back />
      <View style={styles.stack}>
        <View style={styles.profile}>
          <Avatar initials={initialsFor(user)} size={56} />
          <View style={styles.flex}>
            <Text variant="heading" numberOfLines={1}>
              {user?.displayName ?? user?.username ?? 'ALLI runner'}
            </Text>
            {user?.username ? (
              <Text variant="captionStrong" color={colors.textDim} numberOfLines={1}>
                @{user.username}
              </Text>
            ) : null}
            {user?.email ? (
              <Text variant="caption" color={colors.textDim} numberOfLines={1} style={styles.email}>
                {user.email}
              </Text>
            ) : null}
          </View>
        </View>

        <InviteBanner
          title="Invite & earn"
          subtitle={hub ? `${formatMoney(hub.totalEarnedUsdt)} USDT earned across 4 programs` : 'One link per feature, four ways to earn'}
          href="/referrals"
        />

        <Card onPress={() => router.push('/achievements')} style={styles.rank} accessibilityLabel={`Level ${rank.level}. Open achievements`}>
          <RankBadge level={rank.level} size={60} />
          <View style={styles.flex}>
            <Text variant="bodyStrong">Level {rank.level}</Text>
            <Text variant="caption" color={colors.textDim} style={styles.email}>
              {rank.nextAt === null
                ? 'Top level. Your team is the size of a town.'
                : `${rank.toNext} more in your team to reach level ${rank.level + 1}`}
            </Text>
          </View>
          <Icon name="chevronRight" size={24} />
        </Card>

        {groups.map((links, g) => (
          <Card key={g} style={styles.group}>
            {links.map((link) => (
              <Pressable
                key={link.label}
                accessibilityRole="button"
                accessibilityLabel={link.label}
                onPress={() => router.push(link.href)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <Icon name={link.icon} size={24} />
                <Text variant="row" style={styles.flex} numberOfLines={1}>
                  {link.label}
                </Text>
                {link.value ? (
                  <Text variant="captionStrong" color={colors.textDim}>
                    {link.value}
                  </Text>
                ) : null}
                <Icon name="chevronRight" size={24} />
              </Pressable>
            ))}
            {g === groups.length - 1 ? (
              <Fragment>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Logout"
                  onPress={() => setConfirm(true)}
                  style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                >
                  <Icon name="logout" size={24} color={colors.danger} />
                  <Text variant="row" color={colors.danger} style={styles.flex}>
                    Logout
                  </Text>
                </Pressable>
              </Fragment>
            ) : null}
          </Card>
        ))}
      </View>

      <BottomSheet
        visible={confirm}
        title="Logout"
        danger
        onClose={() => setConfirm(false)}
        actions={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setConfirm(false)} style={styles.flex} />
            <Button
              label="Yes, logout"
              onPress={() => {
                setConfirm(false);
                void signOut();
              }}
              style={styles.flex}
            />
          </>
        }
      >
        <Text variant="row" center>
          Are you sure you want to log out?
        </Text>
      </BottomSheet>
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  stack: { gap: 20 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  email: { marginTop: -2 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  group: { gap: spacing.xl, paddingVertical: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 20 },
}));
