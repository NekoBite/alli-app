import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Button, Card, ProgressBar, ShoeMedal, Text } from '@/components';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { formatPoints } from '@/utils/format';

import { SHOE_ORDER, SHOES, shoeFor } from './shoes';
import { useRunStore } from './store';
import { nextTier, stepsPerStar } from './tierProgress';

const perStar = (steps: number) => `${Number.isInteger(steps) ? formatPoints(steps) : steps.toFixed(1)} steps / ★`;

/**
 * The member's shoe tier: every tier's steps per star (from the back office, where the back end sends them), and what
 * to do to reach the next tier — a membership for Silver, direct Silver referrals for Gold.
 */
export function ShoeTierCard({ style }: { style?: StyleProp<ViewStyle> }) {
  useTheme();
  const router = useRouter();
  const profile = useRunStore((s) => s.profile);
  const refresh = useRunStore((s) => s.refresh);

  // The tier lives on the Run profile, which this card may be the first screen to need.
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const shoe = shoeFor(profile.shoeTier);
  const index = SHOE_ORDER.indexOf(shoe.tier);
  const rewardsOf = (tier: (typeof SHOE_ORDER)[number]) => profile.shoeTiers?.find((t) => t.tier === tier);
  const next = nextTier(shoe.tier, profile.tierProgress);
  const nextRewards = next.kind === 'top' ? undefined : rewardsOf(next.next);
  const mine = rewardsOf(shoe.tier);

  return (
    <Card style={[styles.gap, style]}>
      <View style={styles.head}>
        <ShoeMedal tier={shoe.tier} size={56} />
        <View style={[styles.flex, styles.tight]}>
          <Text variant="label" color={colors.textFaint}>
            Your shoe tier
          </Text>
          <Text variant="bodyStrong">
            {shoe.name} · {index + 1} / {SHOE_ORDER.length}
          </Text>
          {mine ? (
            <Text variant="caption" color={colors.accent}>
              {perStar(stepsPerStar(mine))}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.tiers}>
        {SHOE_ORDER.map((tier, i) => {
          const r = rewardsOf(tier);
          const current = tier === shoe.tier;
          return (
            <View
              key={tier}
              style={[styles.tier, current && styles.tierCurrent, i > index && styles.tierLocked]}
              accessibilityLabel={`${SHOES[tier].name}${r ? `, ${perStar(stepsPerStar(r))}` : ''}${current ? ', your tier' : ''}`}
            >
              <ShoeMedal tier={tier} size={32} />
              <Text variant="captionStrong">{SHOES[tier].name}</Text>
              {r ? (
                <Text variant="label" color={current ? colors.accent : colors.textFaint} style={styles.center}>
                  {perStar(stepsPerStar(r))}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={[styles.next, styles.tight]}>
        {next.kind === 'top' ? (
          <Text variant="caption" color={colors.textDim}>
            Top tier. Keep your membership active to stay on Gold.
          </Text>
        ) : (
          <>
            <Text variant="label" color={colors.textFaint}>
              Next: {SHOES[next.next].name}
              {nextRewards ? ` · ${perStar(stepsPerStar(nextRewards))}` : ''}
            </Text>
            {next.kind === 'membership' ? (
              <>
                <Text variant="caption" color={colors.textDim}>
                  Buy a Run Membership to move up to Silver.
                </Text>
                <Button label="Buy Run Membership" size="sm" variant="secondary" onPress={() => router.push('/account/balance?tab=buy')} />
              </>
            ) : (
              <>
                {next.have !== null ? (
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <ProgressBar progress={next.need > 0 ? Math.min(1, next.have / next.need) : 1} />
                    </View>
                    <Text variant="data" color={colors.accent}>
                      {Math.min(next.have, next.need)} / {next.need}
                    </Text>
                  </View>
                ) : null}
                <Text variant="caption" color={colors.textDim}>
                  {next.toGo === null
                    ? `Gold needs ${next.need} direct referrals with a Run Membership.`
                    : next.toGo > 0
                      ? `Invite ${next.toGo} more direct referral${next.toGo === 1 ? '' : 's'} who buy a Run Membership to reach Gold (${next.need} needed).`
                      : 'You have the referrals Gold needs.'}
                  {next.needsMembership ? ' Gold also needs an active Run Membership.' : ''}
                </Text>
              </>
            )}
          </>
        )}
      </View>
    </Card>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  tight: { gap: 4 },
  center: { textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tiers: { flexDirection: 'row', gap: spacing.sm },
  tier: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tierCurrent: { borderColor: colors.accent },
  tierLocked: { opacity: 0.4 },
  next: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
}));
