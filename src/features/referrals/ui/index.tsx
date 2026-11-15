import { StyleSheet, View } from 'react-native';

import { Pill, Text, type IconName } from '@/components';
import type { ShoeTier } from '@/features/run/shoes';
import { colors } from '@/theme';
import { formatLevels, formatRates, triggerText, youGetText, type ReferralRates } from '../rules';
import { useReferralStore } from '../store';
import type { ProgramStatus, ReferralProgramId } from '../types';

// Getters, so the colours follow the theme; plain values would freeze the one at import.
export const TIER_COLOR: Record<ShoeTier, string> = {
  get leather() { return colors.textFaint; },
  get silver() { return colors.textDim; },
  get gold() { return colors.warn; },
};

export function TierBadge({ tier }: { tier: ShoeTier }) {
  return <Pill label={tier} color={TIER_COLOR[tier]} />;
}

export const STATUS_PILL: Record<ProgramStatus, { label: string; color: string }> = {
  earning: { label: 'Earning', get color() { return colors.ok; } },
  locked: { label: 'Locked', get color() { return colors.warn; } },
  comingSoon: { label: 'Coming soon', get color() { return colors.warn; } },
};

/** Short program copy for cards, the share sheet and the per-feature banners. */
export const PROGRAM_COPY: Record<
  ReferralProgramId,
  { icon: IconName; name: string; tagline: string; friendGets: string }
> = {
  run: {
    icon: 'run',
    name: 'ALLI RUN',
    tagline: 'Earn when your team upgrades to Silver',
    friendGets: 'Free wallet + Leather NFT shoe',
  },
  garden: {
    icon: 'garden',
    name: 'Garden',
    tagline: 'Earn when your team buys seeds',
    friendGets: 'Free wallet + a place in your Garden team',
  },
  market: {
    icon: 'market',
    name: 'Marketplace',
    tagline: 'Earn from fees on your team’s orders',
    friendGets: 'Free wallet + 10% back in stars on ALLI orders',
  },
  card: {
    icon: 'creditCard',
    name: 'ALLI Card',
    tagline: 'Reserve your code · waitlist',
    friendGets: 'A place on the card waitlist',
  },
};

/**
 * The commission rates in force, and the text built from them. The numbers are never typed into
 * screen copy: they come from the server's rate table, so a rate the client changes changes here.
 */
export function useRates(): ReferralRates {
  return useReferralStore((s) => s.rates);
}

// ALLI RUN reads its exact levels (a level can be a fixed USDT amount) once the server's have loaded.
export const ratesLabel = (rates: ReferralRates, program: ReferralProgramId): string =>
  program === 'run' && rates.runLevels ? formatLevels(rates.runLevels) : formatRates(rates[program]);
export const youGet = (rates: ReferralRates, program: ReferralProgramId): string => youGetText(program, rates[program], rates.runLevels);
export const triggerOf = (rates: ReferralRates, program: ReferralProgramId): string => triggerText(program, rates[program], rates.runLevels);

/** "20% of their Silver upgrade" for a banner. */
export function useYouGet(program: ReferralProgramId): string {
  return youGet(useRates(), program);
}

/** The line every share surface carries (docs/referral-programs.md §4). */
export function Disclaimer() {
  return (
    <View style={styles.disclaimer}>
      <Text variant="caption" color={colors.textFaint} center style={styles.small}>
        Commissions depend on your team’s purchases; there is no guaranteed income.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disclaimer: { marginTop: 14 },
  small: { fontSize: 12 },
});

export { GenealogyTree } from './GenealogyTree';
