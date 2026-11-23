import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  Icon,
  Pill,
  ProgressBar,
  Screen,
  ScreenHeader,
  SectionHeader,
  ShoeMedal,
  StatTile,
  Text,
  toast,
  comingSoon,
} from '@/components';
import { isAllirun } from '@/config/env';
import { REFERRAL_RULES } from '@/features/referrals/rules';
import { useReferralStore } from '@/features/referrals/store';
import type { ProgramDetail, ReferralProgramId } from '@/features/referrals/types';
import { useRunStore } from '@/features/run/store';
import { SHOE_ORDER, SHOES, shoeFor } from '@/features/run/shoes';
import { Disclaimer, PROGRAM_COPY, ratesLabel, triggerOf, useRates } from '@/features/referrals/ui';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';
import { formatMoney, formatToken } from '@/utils/format';

const isProgram = (v: string | undefined): v is ReferralProgramId =>
  v === 'run' || v === 'garden' || v === 'market' || v === 'card';

/** 6.2–6.5 Program detail — earned, team, trigger, qualification, roll-up, invite link. */
function ProgramScreen() {
  useTheme();
  const router = useRouter();
  const { program } = useLocalSearchParams<{ program: string }>();
  const detail = useReferralStore((s) => (isProgram(program) ? s.details[program] : undefined));
  const loadProgram = useReferralStore((s) => s.loadProgram);
  const error = useReferralStore((s) => s.error);
  const rates = useRates(); // before the early return below: hooks must run in the same order every render

  useEffect(() => {
    if (isProgram(program)) void loadProgram(program);
  }, [program, loadProgram]);

  if (!isProgram(program)) {
    return (
      <Screen>
        <ScreenHeader title="Referral" back />
        <EmptyState title="No such program" body="Pick a program from the referral hub." />
      </Screen>
    );
  }

  const copy = PROGRAM_COPY[program];
  const rules = REFERRAL_RULES[program];
  const share = () => router.push({ pathname: '/referrals/share', params: { program } });

  if (!detail) {
    return (
      <Screen>
        <ScreenHeader eyebrow={`Program · ${rules.title}`} title={`${copy.name} referral`} back />
        <EmptyState title={error ? 'Could not load' : 'Loading'} body={error ?? triggerOf(rates, program)} />
      </Screen>
    );
  }

  return detail.status === 'comingSoon' ? (
    <Waitlist detail={detail} onShare={share} />
  ) : (
    <Live detail={detail} onShare={share} onTree={() => router.push({ pathname: '/referrals/[program]/tree', params: { program } })} />
  );
}

function Live({ detail, onShare, onTree }: { detail: ProgramDetail; onShare: () => void; onTree: () => void }) {
  const copy = PROGRAM_COPY[detail.program];
  const rules = REFERRAL_RULES[detail.program];
  const rates = useRates();
  const gens = detail.teamByGeneration.length;
  const deeper = gens > 1 ? `Gen 2–${gens}` : '';
  const copyLink = async () => {
    await Clipboard.setStringAsync(`https://${detail.link}`);
    toast('Invite link copied', 'ok');
  };
  const rolledUp = detail.rolledUp.usdt || detail.rolledUp.alli;
  const shoeTier = useRunStore((s) => s.profile.shoeTier);
  const refreshRun = useRunStore((s) => s.refresh);
  const shoe = shoeFor(shoeTier);
  const tierIndex = SHOE_ORDER.indexOf(shoe.tier);
  const nextTier = SHOE_ORDER[tierIndex + 1];

  // The shoe tier lives on the Run profile, which this screen may be the first to need.
  useEffect(() => {
    void refreshRun();
  }, [refreshRun]);

  return (
    <Screen footer={<Button label="Share invite" onPress={onShare} />}>
      <ScreenHeader eyebrow={`Program · ${rules.title}`} title={`${copy.name} referral`} back />

      <Card tone="hero" style={styles.gap}>
        <Text variant="label" color={colors.textFaint}>
          Total earned · this program
        </Text>
        <Text style={styles.big}>{formatMoney(detail.earned.usdt)} USDT</Text>
        <Text variant="data" color={colors.textFaint}>
          {detail.earned.alli ? `+ ${formatToken(detail.earned.alli)} ALLI from ALLI-seed purchases · ` : ''}
          Paid to your wallet
        </Text>
      </Card>

      <View style={styles.stats}>
        <StatTile label="Team size" value={String(detail.teamSize)} sub={`Gen 1–${gens}`} />
        <StatTile label="Commission" value={ratesLabel(rates, detail.program)} color={colors.accent} sub={deeper ? `Gen 1 / ${deeper}` : 'Gen 1'} />
      </View>

      <Card style={[styles.rank, styles.block]}>
        <ShoeMedal tier={shoe.tier} size={72} />
        <View style={[styles.flex, styles.gap]}>
          <View style={styles.rowBetween}>
            <Text variant="label" color={colors.textFaint}>
              Your shoe tier
            </Text>
            <Text variant="data" color={colors.accent}>
              {shoe.name} · {tierIndex + 1} / {SHOE_ORDER.length}
            </Text>
          </View>
          <View style={styles.tiers}>
            {SHOE_ORDER.map((tier, i) => (
              <View
                key={tier}
                style={[styles.tier, i > tierIndex && styles.tierLocked]}
                accessibilityLabel={`${SHOES[tier].name} shoe, ${i <= tierIndex ? 'owned' : 'locked'}`}
              >
                <ShoeMedal tier={tier} size={28} />
                <Text variant="label" color={tier === shoe.tier ? colors.accent : colors.textFaint}>
                  ×{SHOES[tier].rewardMultiplier}
                </Text>
              </View>
            ))}
          </View>
          <Text variant="caption" color={colors.textDim}>
            {nextTier
              ? `×${shoe.rewardMultiplier} on the daily quest. ${SHOES[nextTier].name} pays ×${SHOES[nextTier].rewardMultiplier}.`
              : `Top tier. ×${shoe.rewardMultiplier} on the daily quest.`}
          </Text>
        </View>
      </Card>

      <Card style={[styles.gap, styles.block]}>
        <Text variant="caption" color={colors.textDim}>
          <Text variant="bodyStrong" color={colors.accent}>
            ϟ{' '}
          </Text>
          {triggerOf(rates, detail.program)}
        </Text>
      </Card>

      <Card style={[styles.gap, styles.block]}>
        <Text variant="label" color={colors.textFaint}>
          To qualify
        </Text>
        {detail.qualification.map((q) => (
          <View key={q.label} style={styles.check}>
            <Icon
              name={q.met ? 'checkCircle' : 'dangerCircle'}
              size={22}
              color={q.met ? colors.ok : q.soft ? colors.warn : colors.danger}
            />
            <Text variant="caption" color={q.met ? colors.text : colors.warn} style={styles.flex}>
              {q.label}
              {q.detail ? ` · ${q.detail}` : ''}
            </Text>
          </View>
        ))}
        {detail.status === 'locked' ? (
          <Text variant="caption" color={colors.warn}>
            {detail.program === 'run'
              ? 'Locked: while your membership has lapsed, shares that would reach you stay with ALLI. Renew to earn again.'
              : 'Locked: shares that would reach you go to the next qualified member above until you qualify again.'}
          </Text>
        ) : null}
      </Card>

      {detail.program === 'run' ? (
        <Card style={[styles.gap, styles.block]}>
          <Text variant="label" color={colors.accent}>
            How ALLI RUN pays
          </Text>
          <Text variant="caption" color={colors.textDim}>
            Each generation’s share goes straight to that sponsor’s USDT balance. A sponsor whose membership has
            lapsed earns nothing on it, and their share is not passed further up: it stays with ALLI.
          </Text>
        </Card>
      ) : (
      <Card style={[styles.gap, styles.block]}>
        <View style={styles.rowBetween}>
          <Text variant="label" color={colors.accent}>
            Roll-up
          </Text>
          <Text variant="figure" color={colors.ok} style={styles.fig}>
            +{formatMoney(rolledUp)} {detail.rolledUp.usdt ? 'USDT' : 'ALLI'}
          </Text>
        </View>
        <Text variant="caption" color={colors.textDim}>
          If someone between you and the buyer isn’t qualified, their share rolls up to the next
          qualified member above — that can be you.
        </Text>
        <Text variant="caption" color={colors.textFaint}>
          If the buyer’s direct sponsor (Gen 1) isn’t qualified, that share goes to the ALLI
          treasury for project revenue or supply burn.
        </Text>
      </Card>
      )}

      {detail.milestone ? (
        <Card style={[styles.gap, styles.block]}>
          <View style={styles.rowBetween}>
            <Text variant="label" color={colors.textFaint}>
              {detail.milestone.label}
            </Text>
            <Text variant="data" color={colors.accent}>
              {detail.milestone.progress} / {detail.milestone.goal}
            </Text>
          </View>
          <ProgressBar progress={detail.milestone.progress / detail.milestone.goal} />
          <Text variant="caption" color={colors.textDim}>
            {detail.milestone.detail}
          </Text>
        </Card>
      ) : null}

      <Card style={[styles.gap, styles.block]}>
        <Text variant="label" color={colors.textFaint}>
          Your {rules.title} invite link
        </Text>
        <View style={styles.rowBetween}>
          <Text style={styles.link} numberOfLines={1}>
            {detail.link}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Copy invite link" onPress={() => void copyLink()} hitSlop={8}>
            <Pill label="Copy" color={colors.textDim} />
          </Pressable>
        </View>
      </Card>

      <View style={styles.block}>
        <SectionHeader title="Team by generation" actionLabel="Open tree" onAction={onTree} />
        <View style={styles.gens}>
          {detail.teamByGeneration.map((n, i) => (
            <View key={i} style={styles.gen}>
              <Text variant="figure">{n}</Text>
              <Text variant="data" color={colors.textFaint}>
                Gen {i + 1}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <Disclaimer />
    </Screen>
  );
}

function Waitlist({ detail, onShare }: { detail: ProgramDetail; onShare: () => void }) {
  const rules = REFERRAL_RULES[detail.program];
  return (
    <Screen footer={<Button label="Share waitlist link" onPress={onShare} />}>
      <ScreenHeader
        eyebrow={`Program · ${rules.title}`}
        title={`${PROGRAM_COPY[detail.program].name} referral`}
        back
        right={<Pill label="Coming soon" color={colors.warn} />}
      />
      <Card tone="hero" style={styles.gap}>
        <Text variant="label" color={colors.accent}>
          Reserve your code now
        </Text>
        <Text style={styles.code}>{detail.code}</Text>
        <Text variant="caption" color={colors.textDim}>
          Friends who join the waitlist with your code are saved to your Card team and count once
          cards launch.
        </Text>
      </Card>
      <View style={styles.stats}>
        <StatTile label="On waitlist" value={String(detail.waitlist?.friends ?? 0)} sub="friends" />
        <StatTile label="Your spot" value={`#${(detail.waitlist?.queuePosition ?? 0).toLocaleString('en-US')}`} sub="in the queue" />
      </View>
      <Card style={styles.block}>
        <Text variant="caption" color={colors.textDim}>
          <Text variant="bodyStrong" color={colors.accent}>
            ϟ{' '}
          </Text>
          {rules.trigger}
        </Text>
      </Card>
      <Disclaimer />
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  gap: { gap: spacing.md },
  block: { marginTop: 14 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  tiers: { flexDirection: 'row', gap: spacing.md },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tierLocked: { opacity: 0.35 },
  big: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 42, color: colors.text, letterSpacing: -0.6 },
  code: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38, color: colors.text },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: 14 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  fig: { fontSize: 15 },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tick: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  link: { flex: 1, fontFamily: fonts.semiBold, fontSize: 14, color: colors.text },
  gens: { flexDirection: 'row', gap: spacing.sm },
  gen: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
}));

/** On the live site only the ALLI RUN program pays today; the others open with their feature. */
const ProgramScreenSoon = comingSoon(ProgramScreen, {
  title: 'Referral program',
  blurb: 'This program opens when its feature launches. Your ALLI RUN referrals already pay, in USDT, the moment your team buys.',
});

export default function ProgramScreenRoute() {
  const { program } = useLocalSearchParams<{ program: string }>();
  return isAllirun && program !== 'run' ? <ProgramScreenSoon /> : <ProgramScreen />;
}
