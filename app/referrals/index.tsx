import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { BottomSheet, Button, Card, EmptyState, Icon, IconTile, Pill, RankBadge, Screen, ScreenHeader, StatTile, Text, toast } from '@/components';
import { InviteQr } from '@/features/referrals/InviteQr';
import { rankForTeamSize } from '@/features/referrals/rank';
import { PROGRAM_ORDER } from '@/features/referrals/rules';
import { absoluteInviteUrl } from '@/features/referrals/share';
import { useReferralStore } from '@/features/referrals/store';
import type { ProgramSummary } from '@/features/referrals/types';
import { PROGRAM_COPY, ratesLabel, STATUS_PILL, useRates } from '@/features/referrals/ui';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { formatMoney, formatToken } from '@/utils/format';

/** 6.1 Referral hub — every program, each with its own link, team, trigger and rates. */
export default function ReferralHubScreen() {
  useTheme();
  const router = useRouter();
  const { hub, refreshHub, loading, error } = useReferralStore();
  // The program whose QR code is open, if any. One sheet for the whole list, so only one code is ever mounted.
  const [qrFor, setQrFor] = useState<ProgramSummary | null>(null);

  useEffect(() => {
    void refreshHub();
  }, [refreshHub]);

  const byId = new Map(hub?.programs.map((p) => [p.program, p]));
  const qrUrl = absoluteInviteUrl(qrFor?.link);

  const copyLink = async (p: ProgramSummary) => {
    const url = absoluteInviteUrl(p.link);
    if (!url) {
      toast('Choose a username first: your username is your invite link', 'error');
      router.push('/account/username');
      return;
    }
    await Clipboard.setStringAsync(url);
    toast('Invite link copied', 'ok');
  };

  return (
    <Screen onRefresh={() => void refreshHub()} refreshing={loading}>
      <ScreenHeader eyebrow="Referral programs" title="Invite & earn" back />

      {!hub ? (
        <EmptyState
          title={error ? 'Could not load your programs' : 'Loading'}
          body={error ?? 'One link and one team per feature.'}
          actionLabel={error ? 'Retry' : undefined}
          onAction={error ? () => void refreshHub() : undefined}
        />
      ) : (
        <>
          <Card tone="hero" style={styles.hero}>
            <Text variant="label" color={colors.textFaint}>
              Earned across all programs
            </Text>
            <Text style={styles.big}>{formatMoney(hub.totalEarnedUsdt)} USDT</Text>
            <View style={styles.stats}>
              <StatTile label="Paid out" value={formatMoney(hub.paidOutUsdt)} sub="USDT" />
              <StatTile label="Rolled up to you" value={formatMoney(hub.rolledUpUsdt)} sub="USDT" />
            </View>
          </Card>

          <Text variant="caption" color={colors.textDim} style={styles.intro}>
            Every feature has its own referral program: its own link, team, trigger and rates.
          </Text>

          <View style={styles.list}>
            {PROGRAM_ORDER.map((id) => {
              const p = byId.get(id);
              return p ? (
                <ProgramCard
                  key={id}
                  p={p}
                  onPress={() => router.push({ pathname: '/referrals/[program]', params: { program: id } })}
                  onQr={() => setQrFor(p)}
                  onCopy={() => void copyLink(p)}
                />
              ) : null;
            })}
          </View>
          <Text variant="caption" color={colors.textFaint} style={styles.intro}>
            {byId.has('garden') ? 'Garden, Market and Card' : 'Market and Card'} rates are proposals and may change before launch.
          </Text>
        </>
      )}

      <BottomSheet
        visible={qrFor !== null}
        title={qrFor ? `${PROGRAM_COPY[qrFor.program].name} invite code` : 'Invite code'}
        onClose={() => setQrFor(null)}
        actions={
          qrFor ? (
            <>
              <Button label="Copy link" onPress={() => void copyLink(qrFor)} style={styles.flex} />
              <Button
                label="Share…"
                variant="secondary"
                style={styles.flex}
                onPress={() => {
                  const program = qrFor.program;
                  setQrFor(null);
                  router.push({ pathname: '/referrals/share', params: { program } });
                }}
              />
            </>
          ) : null
        }
      >
        {qrFor ? (
          <View style={styles.qrBody}>
            <InviteQr url={qrUrl} label={qrUrl ? (qrFor.code ? `@${qrFor.code}` : '') : ''} onPress={() => void copyLink(qrFor)} />
            <Text variant="caption" color={colors.textDim} center>
              {qrUrl
                ? 'A friend who scans this joins your team directly under you and stays there. Tap the link to copy it.'
                : 'Pick a username first: your username is your invite link and your QR code.'}
            </Text>
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

function ProgramCard({
  p,
  onPress,
  onQr,
  onCopy,
}: {
  p: ProgramSummary;
  onPress: () => void;
  onQr: () => void;
  onCopy: () => void;
}) {
  const copy = PROGRAM_COPY[p.program];
  const rates = useRates();
  const status = STATUS_PILL[p.status];
  const rank = rankForTeamSize(p.teamSize);
  const earned =
    p.earned.usdt || !p.earned.alli ? formatMoney(p.earned.usdt) : `${formatToken(p.earned.alli)} ALLI`;
  const soon = p.status === 'comingSoon';
  return (
    // Not a pressable Card: two real buttons live inside it, and a button inside a pressable card is a trap on
    // the web build, where a tap on the child can reach the parent and open the program instead. The whole
    // upper block is the pressable target instead, with the button row outside it, so each tap has one owner.
    <Card style={styles.program}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${copy.name} referral program`}
        style={styles.body}
      >
        <View style={styles.head}>
          <IconTile icon={copy.icon} size={44} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" style={styles.name}>
              {copy.name}
            </Text>
            <Text variant="caption" color={colors.textDim}>
              {copy.tagline}
            </Text>
          </View>
          {soon ? null : <RankBadge level={rank.level} size={44} />}
          <Icon name="chevronRight" size={20} color={colors.textFaint} />
        </View>
        {soon ? null : (
          <View style={styles.stats}>
            <StatTile kind="bare" label="Earned" value={earned} color={colors.ok} />
            <StatTile kind="bare" label="Team" value={String(p.teamSize)} />
            <StatTile kind="bare" label="Rate" value={ratesLabel(rates, p.program).replace(/ \/ /g, '/')} color={colors.accent} />
          </View>
        )}
        <View style={styles.foot}>
          <Pill label={status.label} color={status.color} />
          {soon ? null : (
            <Text variant="data" color={colors.textFaint}>
              Rank · Level {rank.level}
            </Text>
          )}
        </View>
      </Pressable>
      {/* These two spare the member the trip into the program when all they want is the code or the link. On a
          waitlist program the code is reserved already, so the QR is offered all the same. */}
      <View style={styles.invite}>
        <Button label="Show QR code" variant="outline" size="sm" icon={<Icon name="qr" size={16} color={colors.text} />} onPress={onQr} style={styles.flex} />
        <Button
          label="Copy invite link"
          variant="ghost"
          size="sm"
          icon={<Icon name="copy" size={16} color={colors.accent} />}
          onPress={onCopy}
          style={styles.flex}
        />
      </View>
    </Card>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  hero: { gap: spacing.md },
  big: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 42, color: colors.text, letterSpacing: -0.6 },
  stats: { flexDirection: 'row', gap: spacing.sm },
  intro: { marginVertical: 14 },
  list: { gap: spacing.md },
  program: { gap: 14 },
  body: { gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { fontSize: 16 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  invite: { flexDirection: 'row', gap: spacing.sm, paddingTop: 2 },
  qrBody: { alignItems: 'center', gap: spacing.md },
}));
