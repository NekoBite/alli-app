import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, Logo, Meter, RankBadge, ShoeMedal, Text } from '@/components';
import { StepRing } from '@/features/run/ui/StepRing';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

const PAGES = [
  {
    title: 'Walk 6,000 steps, earn stars',
    body: 'Every day has one quest. Finish it and the stars are yours, with the route, time and distance on record.',
  },
  {
    title: 'Grow a garden while you sleep',
    body: 'Plant a seed, keep water, sun and soil above the line, and each night leaves stars on the branches.',
  },
  {
    title: 'Turn stars into ALLI',
    body: 'Exchange stars for ALLI on BNB Smart Chain, upgrade your shoes to earn more, and invite a team.',
  },
] as const;

/** What the phone in the picture shows on each page: live components, so they follow the theme. */
function Preview({ page }: { page: number }) {
  if (page === 0) {
    return (
      <View style={styles.preview}>
        <StepRing steps={4805} goal={6000} size={170} />
      </View>
    );
  }
  if (page === 1) {
    return (
      <View style={styles.preview}>
        <View style={styles.plant}>
          <Icon name="gardenFill" size={64} color={colors.accent} />
        </View>
        <View style={styles.meters}>
          <Meter label="Water" value={0.82} threshold={0.4} />
          <Meter label="Sun" value={0.64} threshold={0.4} />
          <Meter label="Soil" value={0.3} threshold={0.4} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.preview}>
      <View style={styles.medals}>
        <ShoeMedal tier="gold" size={84} />
        <RankBadge level={9} size={84} />
      </View>
      <Text variant="heading" center>
        1,240 ★
      </Text>
      <Text variant="caption" color={colors.textDim} center>
        = 12.40 ALLI
      </Text>
    </View>
  );
}

/**
 * The front page, for every signed-out visitor: a phone on the brand colour, a sheet with a line about each of ALLI's
 * pillars, page dots, and Get started, which asks whether to create an account or sign in.
 */
export default function WelcomeScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const go = (mode: 'signup' | 'signin') => router.push({ pathname: '/sign-in', params: { mode } });
  const last = page === PAGES.length - 1;
  const copy = PAGES[page]!;

  return (
    <View style={styles.root}>
      <View style={[styles.stage, { paddingTop: insets.top + spacing.lg }]}>
        <View style={styles.brand}>
          <Logo size={32} inverse />
          <Text variant="heading" color={colors.onPrimary}>
            ALLI
          </Text>
        </View>
        <View style={styles.phone}>
          <View style={styles.notch} />
          <Preview page={page} />
        </View>
      </View>

      <View style={styles.sheet}>
        <View style={styles.copy} accessibilityLiveRegion="polite">
          <Text variant="titleLarge" center>
            {copy.title}
          </Text>
          <Text variant="subtitle" center color={colors.textDim}>
            {copy.body}
          </Text>
        </View>
        <View style={styles.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.xl }]}>
        {choosing ? (
          <>
            <Text variant="body" color={colors.textDim} center>
              New to ALLI? Create an account with your email. Already a member? Sign in.
            </Text>
            <View style={styles.row}>
              <Button label="Sign in" variant="secondary" onPress={() => go('signin')} style={styles.flex} />
              <Button label="Create an account" onPress={() => go('signup')} style={styles.flex} />
            </View>
          </>
        ) : (
          <View style={styles.row}>
            {last ? null : <Button label="Next" variant="secondary" onPress={() => setPage(page + 1)} style={styles.flex} />}
            <Button label="Get started" onPress={() => setChoosing(true)} style={styles.flex} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = themed(() => ({
  root: { flex: 1, backgroundColor: colors.primary },
  flex: { flex: 1 },
  stage: { flex: 1, alignItems: 'center', gap: spacing.lg, overflow: 'hidden' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // The phone runs off the bottom of the stage, as the kit's does behind its sheet.
  phone: {
    width: 250,
    flex: 1,
    marginBottom: -40,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    borderWidth: 8,
    borderBottomWidth: 0,
    borderColor: '#0E0F12',
    backgroundColor: colors.bg,
    alignItems: 'center',
    overflow: 'hidden',
  },
  notch: { width: 84, height: 22, borderRadius: 11, backgroundColor: '#0E0F12', marginTop: 8 },
  preview: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  plant: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meters: { alignSelf: 'stretch' },
  medals: { flexDirection: 'row', gap: spacing.sm },
  sheet: {
    backgroundColor: colors.bgPlain,
    borderTopLeftRadius: radius.xl * 2,
    borderTopRightRadius: radius.xl * 2,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
    gap: spacing.xl,
  },
  copy: { gap: spacing.md },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.track },
  dotOn: { width: 32, backgroundColor: colors.primary },
  row: { flexDirection: 'row', gap: spacing.lg },
  actions: {
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xl,
    backgroundColor: colors.bgPlain,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
