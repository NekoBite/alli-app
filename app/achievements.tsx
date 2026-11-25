import { router } from 'expo-router';
import { goBack } from '@/utils/back';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton, Card, Icon, RankBadge, Text } from '@/components';
import { MAX_RANK, RANK_THRESHOLDS, rankForTeamSize } from '@/features/referrals/rank';
import { useReferralStore } from '@/features/referrals/store';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * Achievements, after the kit's levels page: the current badge on a brand header, then every
 * level in a grid. ALLI's levels are referral ranks, earned by the size of your largest team
 * (`rank.ts`); they are recognition only and change no commission.
 */
export default function AchievementsScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const hub = useReferralStore((s) => s.hub);
  const refreshHub = useReferralStore((s) => s.refreshHub);

  useEffect(() => {
    void refreshHub();
  }, [refreshHub]);

  const largestTeam = Math.max(0, ...(hub?.programs ?? []).map((p) => p.teamSize));
  const rank = rankForTeamSize(largestTeam);
  const levels = Array.from({ length: MAX_RANK }, (_, i) => i + 1);

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { paddingTop: insets.top }]}>
        <View style={styles.bar}>
          <BackButtonOnBrand />
          <Text variant="title" color={colors.onPrimary}>
            Achievements
          </Text>
        </View>
        <RankBadge level={rank.level} size={160} />
        <Text variant="heading" color={colors.onPrimary}>
          Level {rank.level}
        </Text>
        <Text variant="body" color={colors.onPrimary} center>
          {largestTeam === 0
            ? 'Invite your first runner to start climbing.'
            : `${largestTeam} ${largestTeam === 1 ? 'person' : 'people'} in your largest team`}
        </Text>
      </View>

      <Card style={styles.grid}>
        {levels.map((level) => {
          const passed = level < rank.level;
          const current = level === rank.level;
          const need = RANK_THRESHOLDS[level - 1] ?? 0;
          return (
            <View key={level} style={styles.cell} accessibilityLabel={`Level ${level}: ${passed ? 'passed' : current ? 'your level' : `needs a team of ${need}`}`}>
              <View>
                <RankBadge level={level} size={72} style={passed || current ? undefined : styles.locked} />
                {passed || current ? null : (
                  <View style={styles.lock}>
                    <Icon name="lock" size={18} color={colors.textFaint} />
                  </View>
                )}
              </View>
              <Text variant="captionStrong">Level {level}</Text>
              <Text variant="label" color={current ? colors.accent : colors.textFaint} center style={styles.note}>
                {passed ? 'Passed' : current ? 'Your level' : `Team of ${need}`}
              </Text>
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

/** The back arrow in the ink that reads on green. */
function BackButtonOnBrand() {
  return (
    <View style={styles.back}>
      <BackButton onPress={() => goBack(router)} color={colors.onPrimary} />
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.bg },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.gutter,
    paddingBottom: 96,
    backgroundColor: colors.primary,
  },
  bar: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 72 },
  back: { position: 'absolute', left: 0 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: -72,
    marginHorizontal: spacing.gutter,
    paddingVertical: spacing.xl,
    rowGap: spacing.xl,
  },
  cell: { width: '33.33%', alignItems: 'center' },
  locked: { opacity: 0.25 },
  lock: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  note: { paddingHorizontal: 4, marginTop: -2 },
}));
