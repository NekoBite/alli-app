import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  BarChart,
  Button,
  Card,
  Dialog,
  Divider,
  EmptyState,
  InviteBanner,
  Metrics,
  Pill,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  ShoeMedal,
  Text,
  Icon,
} from '@/components';
import { isAllirun } from '@/config/env';
import { SeasonCard } from '@/features/landing/SeasonCard';
import { useYouGet } from '@/features/referrals/ui';
import { weekGoals } from '@/features/run/goals';
import { questProgress, REWARD_RULES, starsToAlli } from '@/features/run/rewards';
import { SHOE_ORDER, SHOES, shoeFor, type ShoeTier } from '@/features/run/shoes';
import { stepAllowance } from '@/features/run/stepRewards';
import { useRunStore } from '@/features/run/store';
import { RunList } from '@/features/run/ui/RunList';
import { runApi } from '@/services/api';
import { publicInfo } from '@/services/api/allirun';
import { colors, palette, radius, spacing, themed, useTheme } from '@/theme';
import { formatPoints, formatStars, formatToken } from '@/utils/format';

/** 2.2 ALLI RUN — the run hub: quest, run balance, stars, shoes and the week. */
export default function RunScreen() {
  useTheme();
  const youGetRun = useYouGet('run');
  const router = useRouter();
  const { history, profile, entitlement, entitlementError, refresh, loading, canStart } = useRunStore();
  const week = weekGoals(history);
  const [day, setDay] = useState(week.length - 1);
  const [shoeOpen, setShoeOpen] = useState<ShoeTier | null>(null);
  // Free run cycles every new account gets: what the Leather shoe says it gives.
  const [freeRuns, setFreeRuns] = useState<number | null>(null);
  useEffect(() => {
    if (!isAllirun) return;
    publicInfo().then(
      (info) => setFreeRuns(info.signupRunCycles ?? null),
      () => undefined,
    );
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const start = canStart();
  const shoe = shoeFor(profile.shoeTier);
  const top = SHOES[SHOE_ORDER[SHOE_ORDER.length - 1] ?? 'leather'];
  const member = entitlement.membership.status === 'active';
  const noRunsLeft = entitlement.runsLeft <= 0 && !entitlementError;
  // Where stars are paid per steps: the steps the run cycles still cover, instead of a fixed daily goal.
  const allowance = entitlementError ? null : stepAllowance(entitlement.runsLeft, profile.stepRewards);

  return (
    <Screen inTabs onRefresh={refresh} refreshing={loading}>
      <ScreenHeader
        eyebrow="Run the future"
        title="ALLI RUN"
        right={<Pill label={member ? 'Member' : 'No membership'} color={member ? colors.ok : colors.textFaint} />}
      />

      <View style={styles.stack}>
        <SeasonCard />
        <InviteBanner title="Invite runners" subtitle={youGetRun} href="/referrals/run" icon="addUser" />

        <Card style={styles.gap}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text variant="captionStrong" color={colors.textDim}>
                {allowance !== null ? 'Steps today · steps your run cycles cover' : 'Today’s quest'}
              </Text>
              <Text variant="figure">
                {formatPoints(profile.stepsToday)}
                <Text variant="body" color={colors.textDim}>
                  {' '}
                  / {formatPoints(allowance ?? REWARD_RULES.dailyStepGoal)} steps
                </Text>
              </Text>
            </View>
            <Button label="Start" size="sm" disabled={!start.ok} onPress={() => router.push('/run/active')} style={styles.start} />
          </View>
          <ProgressBar
            progress={allowance !== null ? (allowance > 0 ? Math.min(1, profile.stepsToday / allowance) : 0) : questProgress(profile.stepsToday)}
          />
          {start.reason ? (
            <Text variant="caption" color={colors.warn}>
              {start.reason}
            </Text>
          ) : null}
        </Card>

        <Card style={styles.gap}>
          <SectionHeader title="Run balance" actionLabel="Buy runs" onAction={() => router.push('/run/credits')} />
          <Metrics
            bare
            items={[
              {
                icon: 'calendar',
                tint: palette.blue,
                // On the live site a run uses one cycle per star reward, so the count is cycles used.
                value: isAllirun ? String(entitlement.runsThisMonth) : `${entitlement.runsThisMonth}/${entitlement.membership.runsPerRenewal}`,
                label: isAllirun ? 'used this month' : 'this month',
              },
              {
                icon: 'ticketStar',
                tint: palette.orange,
                value: entitlementError ? '—' : String(entitlement.runsLeft),
                label: 'runs left',
                color: noRunsLeft ? colors.warn : undefined,
              },
              { icon: 'fire', tint: palette.red, value: String(profile.streakDays), label: 'day streak' },
            ]}
          />
          {runApi.getCycleHistory ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/run/cycles')} style={styles.historyLink} hitSlop={6}>
              <Text variant="captionStrong" color={colors.accent}>
                Run cycle history
              </Text>
              <Icon name="chevronRight" size={14} color={colors.accent} />
            </Pressable>
          ) : null}
          {entitlementError ? (
            <Text variant="caption" color={colors.textFaint}>
              Run credits could not be read. The server decides whether a run is recorded.
            </Text>
          ) : null}
        </Card>

        <Card style={styles.gap}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text variant="captionStrong" color={colors.textDim}>
                Stars
              </Text>
              <Text variant="title">{formatStars(profile.starsBalance)} ★</Text>
            </View>
            <Button
              label={isAllirun ? 'Swap' : 'Exchange'}
              variant="secondary"
              size="sm"
              disabled={isAllirun ? !profile.stepRewards : profile.starsBalance <= 0}
              onPress={() => router.push('/run/stars')}
            />
          </View>
          <Text variant="label" color={colors.textFaint}>
            {isAllirun
              ? profile.stepRewards
                ? `${formatStars(profile.stepRewards.starsPerReward)} ★ for every ${formatPoints(profile.stepRewards.stepsPerReward)} steps, collected when you stop.${
                    profile.stepRewards.stepCarry > 0 ? ` ${formatPoints(profile.stepRewards.stepCarry)} steps saved for your next run.` : ''
                  } Swap stars for ALLI.`
                : 'Earning stars from runs and exchanging them for ALLI are coming soon.'
              : `1 ★ = ${formatToken(starsToAlli(1))} ALLI · exchange any time`}
          </Text>
        </Card>

        <Card style={styles.gap}>
          <SectionHeader title="Your shoes" note={`up to ${top.rewardMultiplier}×`} />
          <View style={styles.shoes}>
            {SHOE_ORDER.map((tier) => {
              const owned = SHOE_ORDER.indexOf(tier) <= SHOE_ORDER.indexOf(shoe.tier);
              const current = tier === shoe.tier;
              return (
                <Pressable
                  key={tier}
                  accessibilityRole="button"
                  accessibilityLabel={`${SHOES[tier].name} shoe, ${owned ? 'owned' : 'locked'}`}
                  onPress={() => setShoeOpen(tier)}
                  style={[styles.shoe, current && styles.shoeCurrent, !owned && styles.shoeLocked]}
                >
                  <ShoeMedal tier={tier} size={56} />
                  <Text variant="captionStrong">{SHOES[tier].name}</Text>
                  <Text variant="label" color={current ? colors.accent : colors.textFaint}>
                    ×{SHOES[tier].rewardMultiplier.toFixed(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.gap}>
          <SectionHeader title="This week" actionLabel="Report" onAction={() => router.push('/run/report')} />
          <Divider />
          <BarChart
            bars={week.map((d) => ({ key: d.day, label: d.isToday ? 'Today' : d.label, value: d.steps }))}
            selected={day}
            onSelect={setDay}
            max={REWARD_RULES.dailyStepGoal}
            format={formatPoints}
            unit="steps"
            height={170}
          />
        </Card>

        <SectionHeader title="Recent runs" actionLabel={history.length ? 'History' : undefined} onAction={() => router.push('/run/history')} />
        {history.length === 0 ? (
          <EmptyState
            icon="run"
            title="No runs yet"
            body="Finished runs show up here with the steps they added to the quest, and why."
          />
        ) : (
          <RunList runs={history.slice(0, 5)} />
        )}
      </View>

      <ShoeDialog
        tier={shoeOpen}
        ownedTier={shoe.tier}
        member={member}
        membershipPriceUsdt={entitlement.membership.priceUsdt}
        invitesNeeded={profile.tierProgress?.goldDirectReferrals ?? 5}
        invitesSoFar={profile.tierProgress?.silverDirects ?? 0}
        freeRuns={freeRuns}
        onClose={() => setShoeOpen(null)}
      />
    </Screen>
  );
}

/**
 * What a shoe does and, for one not owned yet, how to get it. Shoes are not bought: a membership gives Silver, and a
 * membership plus `invitesNeeded` direct referrals on Silver or better gives Gold (the server decides).
 */
function ShoeDialog({
  tier,
  ownedTier,
  member,
  membershipPriceUsdt,
  invitesNeeded,
  invitesSoFar,
  freeRuns,
  onClose,
}: {
  tier: ShoeTier | null;
  ownedTier: ShoeTier;
  member: boolean;
  membershipPriceUsdt: number;
  invitesNeeded: number;
  invitesSoFar: number;
  freeRuns: number | null;
  onClose: () => void;
}) {
  const router = useRouter();
  if (!tier) return null;
  const shoe = SHOES[tier];
  const owned = SHOE_ORDER.indexOf(tier) <= SHOE_ORDER.indexOf(ownedTier);
  const gold = tier === 'gold';
  const go = (path: '/run/credits' | '/referrals/run') => {
    onClose();
    router.push(path);
  };

  const owns = `${shoe.blurb} ×${shoe.rewardMultiplier.toFixed(1)} on the daily quest.`;
  let body = owns;
  // Leather is the free shoe: it says what comes free with it.
  if (tier === 'leather' && freeRuns && freeRuns > 0) body = `Enjoy free ${freeRuns} run cycle${freeRuns === 1 ? '' : 's'}`;
  if (!owned) {
    if (!member) {
      body = gold
        ? `Not owned yet: upgrade by becoming a member and successfully inviting ${invitesNeeded} members.`
        : 'Not owned yet: upgrade by becoming a member.';
    } else {
      body = `Not owned yet: upgrade by successfully inviting ${invitesNeeded} members (${Math.min(invitesSoFar, invitesNeeded)} of ${invitesNeeded} so far).`;
    }
  }

  const upgrade = { label: `Upgrade · ${membershipPriceUsdt} USDT per month`, onPress: () => go('/run/credits') };
  const invite = { label: 'Invite friends', onPress: () => go('/referrals/run') };
  const needsMembership = !owned && !member;
  const primary = owned ? { label: 'OK', onPress: onClose } : needsMembership ? upgrade : invite;

  return (
    <Dialog
      visible
      art={<ShoeMedal tier={tier} size={120} />}
      title={`${shoe.name} shoe`}
      body={body}
      primary={primary}
      extra={!owned && gold && needsMembership ? invite : undefined}
      secondary={owned ? undefined : { label: 'Not now', onPress: onClose }}
      onClose={onClose}
    />
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  stack: { gap: spacing.lg },
  gap: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  start: { minWidth: 88 },
  shoes: { flexDirection: 'row', gap: spacing.sm },
  shoe: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface2,
  },
  shoeCurrent: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  shoeLocked: { opacity: 0.5 },
  historyLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
}));
