import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Divider,
  Icon,
  InviteBanner,
  NotificationBell,
  ListRow,
  Metrics,
  ProgressBar,
  RoundButton,
  Screen,
  ScreenHeader,
  Text,
  SoonCover,
} from '@/components';
import { isAllirun } from '@/config/env';
import { BuyRunMembershipButton } from '@/features/account/BuyRunMembershipButton';
import { useAuthStore } from '@/features/auth/store';
import { useGardenStore } from '@/features/garden/store';
import { MembershipNotice } from '@/features/membership/MembershipNotice';
import { useNotificationStore } from '@/features/notifications/store';
import { initialsFor } from '@/features/profile/menu';
import { formatCount, msLeft, progressFraction } from '@/features/quests/quests';
import { useQuestStore } from '@/features/quests/store';
import { useReferralStore } from '@/features/referrals/store';
import { weekGoals } from '@/features/run/goals';
import { REWARD_RULES } from '@/features/run/rewards';
import { stepAllowance } from '@/features/run/stepRewards';
import { useRunStore } from '@/features/run/store';
import { StepRing } from '@/features/run/ui/StepRing';
import { WeekStrip } from '@/features/run/ui/WeekStrip';
import { useWalletStore } from '@/features/wallet/store';
import { accountApi, type Account } from '@/services/api';
import { colors, palette, radius, spacing, themed, useTheme } from '@/theme';
import { formatMoney, formatPoints, formatStars, formatToken } from '@/utils/format';

function greeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * 2.1 Today, laid out as the kit's Home: the step ring with its play button, the three figures
 * under it, the week in rings, then the garden, the weekly quest and the balance.
 */
export default function TodayScreen() {
  useTheme();
  const router = useRouter();
  const run = useRunStore();
  const garden = useGardenStore();
  const wallet = useWalletStore();
  const quest = useQuestStore();
  const hub = useReferralStore((s) => s.hub);
  const refreshHub = useReferralStore((s) => s.refreshHub);
  const runTeam = useReferralStore((s) => s.downlines.run);
  const loadDownline = useReferralStore((s) => s.loadDownline);
  const user = useAuthStore((s) => s.user);
  const refreshBell = useNotificationStore((s) => s.refresh);
  // The membership button at the top: buy or renew, with the live price. Read again each time Today is shown.
  const [account, setAccount] = useState<Account | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      accountApi.get().then((a) => live && setAccount(a), () => undefined);
      return () => {
        live = false;
      };
    }, []),
  );

  const refreshAll = () => {
    void run.refresh();
    void garden.refresh();
    void wallet.load();
    void quest.refresh();
    void refreshHub();
    void loadDownline('run');
    void refreshBell();
  };

  useEffect(() => {
    refreshAll();
    // Run once on mount; each store guards its own refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const views = garden.views();
  const sparklesWaiting = views.reduce((sum, view) => sum + view.claimableStars, 0);
  const alli = wallet.balanceOf('ALLI');
  const canRun = run.canStart();
  const firstName = user?.displayName?.split(/\s+/)[0] ?? 'runner';
  const noRunsLeft = run.entitlement.runsLeft <= 0 && !run.entitlementError;
  // The steps the member's run cycles still pay stars for (1,000 cycles × 200 steps = 200,000), where stars are paid
  // per steps; otherwise today's step goal.
  const allowance = run.entitlementError ? null : stepAllowance(run.entitlement.runsLeft, run.profile.stepRewards);
  const teamSize = runTeam?.total ?? hub?.programs.find((p) => p.program === 'run')?.teamSize;
  const standIns = runTeam?.members.filter((m) => m.standIn).length ?? 0;

  const snapshot = quest.snapshot;
  const weekLeftDays = snapshot
    ? Math.ceil(msLeft(snapshot.current.quest, snapshot.serverTime) / 86_400_000)
    : 0;

  return (
    <Screen inTabs onRefresh={refreshAll} refreshing={run.loading}>
      <MembershipNotice account={account} who={account?.username ?? user?.id ?? ''} />
      <ScreenHeader
        title={`${greeting()}, ${firstName}`}
        titleLines={2}
        right={
          <View style={styles.headerRight}>
            <NotificationBell />
            <Avatar initials={initialsFor(user)} onPress={() => router.push('/account')} />
          </View>
        }
      />

      <View style={styles.stack}>
        <BuyRunMembershipButton account={account} onPress={() => router.push('/account/balance?tab=buy')} style={styles.membership} />

        <InviteBanner
          title="Invite & earn"
          subtitle={
            isAllirun
              ? `Your Run team · ${formatMoney(hub?.totalEarnedUsdt ?? 0)} USDT earned`
              : hub
                ? `4 referral programs · ${formatMoney(hub.totalEarnedUsdt)} USDT earned`
                : '4 referral programs · one link per feature'
          }
          href="/referrals"
        />


        <Card style={styles.ringCard}>
          <StepRing steps={run.profile.stepsToday} goal={allowance ?? REWARD_RULES.dailyStepGoal}>
            <RoundButton
              icon="play"
              label="Start a run"
              disabled={!canRun.ok}
              onPress={() => router.push('/run/active')}
            />
          </StepRing>
          {allowance !== null ? (
            <Text variant="caption" color={colors.textDim} center>
              {run.entitlement.runsLeft === 1
                ? `Your 1 run cycle pays stars for ${formatPoints(allowance)} more steps`
                : `Your ${formatPoints(run.entitlement.runsLeft)} run cycles pay stars for ${formatPoints(allowance)} more steps`}
            </Text>
          ) : null}
          {canRun.reason ? (
            <Text variant="caption" color={colors.warn} center>
              {canRun.reason}
            </Text>
          ) : null}
        </Card>

        <Metrics
          items={[
            { icon: 'star', tint: palette.amber, value: formatStars(run.profile.starsEarnedToday), label: 'stars today' },
            {
              icon: 'ticketStar',
              tint: palette.orange,
              value: run.entitlementError ? '—' : String(run.entitlement.runsLeft),
              label: 'runs left',
              color: noRunsLeft ? colors.warn : undefined,
            },
            { icon: 'fire', tint: palette.red, value: String(run.profile.streakDays), label: 'day streak' },
          ]}
        />

        <Card style={styles.progress}>
          <View style={styles.rowBetween}>
            <Text variant="heading">Your Progress</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open the report"
              onPress={() => router.push('/run/report')}
              style={styles.chip}
              hitSlop={6}
            >
              <Text variant="captionStrong">This week</Text>
              <Icon name="chevronRight" size={14} />
            </Pressable>
          </View>
          <Divider />
          <WeekStrip days={weekGoals(run.history)} />
        </Card>

        <Button
          label="Run Team Member"
          hint={
            teamSize === undefined
              ? undefined
              : `${teamSize} member${teamSize === 1 ? '' : 's'}${standIns ? ` · +${standIns} from your old AURA RUN team` : ''}`
          }
          variant="outline"
          icon={<Icon name="users" size={20} color={colors.text} />}
          onPress={() => router.push({ pathname: '/referrals/[program]/tree', params: { program: 'run' } })}
        />

        <SoonCover>
        <Card style={styles.tight}>
          <ListRow
            icon="garden"
            title="Garden"
            subtitle={
              views.length === 0
                ? 'Plant a seed to start earning overnight'
                : `${formatStars(sparklesWaiting)} sparkles on your trees`
            }
            value={`+${formatStars(sparklesWaiting)} ★`}
            valueSub="collect"
            onPress={() => router.push('/(tabs)/garden')}
          />
        </Card>
        </SoonCover>

        {snapshot ? (
          <SoonCover>
          <Card onPress={() => router.push('/quests/weekly')} style={styles.weekly} accessibilityLabel="Weekly community quest">
            <View style={styles.rowBetween}>
              <Text variant="captionStrong" color={colors.textDim}>
                Weekly community quest
              </Text>
              <Text variant="label" color={colors.textFaint}>
                {weekLeftDays}d left
              </Text>
            </View>
            <Text variant="bodyStrong">{snapshot.current.quest.title}</Text>
            <ProgressBar progress={progressFraction(snapshot.current)} height={8} />
            <Text variant="label" color={colors.textFaint}>
              {formatCount(snapshot.current.community)} / {formatCount(snapshot.current.quest.goal)} ·{' '}
              {Math.round(progressFraction(snapshot.current) * 100)}%
            </Text>
          </Card>
          </SoonCover>
        ) : null}

        <SoonCover>
        <Card style={styles.tight}>
          <ListRow
            icon="wallet"
            title="ALLI balance"
            subtitle="BEP-20 · BNB Smart Chain"
            value={alli ? formatToken(alli.formatted) : '—'}
            valueSub="ALLI"
            onPress={() => router.push('/(tabs)/wallet')}
          />
        </Card>
        </SoonCover>
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  membership: { marginHorizontal: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ringCard: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  progress: { gap: spacing.lg },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 34,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  tight: { paddingVertical: spacing.sm },
  weekly: { gap: spacing.sm },
}));
