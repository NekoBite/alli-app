import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Button, Card, Icon, Logo, Row, Screen, ScreenHeader, Segmented, Text, toast } from '@/components';
import { isAllirun } from '@/config/env';
import { useAuthStore } from '@/features/auth/store';
import { canSaveQrImage, saveQrImage } from '@/features/referrals/qrImage';
import { PROGRAM_ORDER } from '@/features/referrals/rules';
import { absoluteInviteUrl, displayInviteUrl, inviteMessage, SHARE_TARGETS, shareUrl } from '@/features/referrals/share';
import { useReferralStore } from '@/features/referrals/store';
import type { ReferralProgramId } from '@/features/referrals/types';
import { Disclaimer, PROGRAM_COPY, useYouGet } from '@/features/referrals/ui';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';

const LABEL: Record<ReferralProgramId, string> = { run: 'Run', garden: 'Garden', market: 'Market', card: 'Card' };
const QR_ID = 'alli-invite-qr';

/** 6.7 Share invite: the link, its QR code, and every way to send it. */
export default function ShareInviteScreen() {
  useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ program?: string }>();
  const { hub, refreshHub } = useReferralStore();
  const username = useAuthStore((s) => s.user?.username ?? null);
  const [saving, setSaving] = useState(false);
  // The live site has one live program (ALLI RUN); its link is the member's username.
  const [program, setProgram] = useState<ReferralProgramId>(
    isAllirun ? 'run' : PROGRAM_ORDER.find((p) => p === params.program) ?? 'run',
  );

  useEffect(() => {
    void refreshHub();
  }, [refreshHub, username]);

  const summary = hub?.programs.find((p) => p.program === program);
  const url = absoluteInviteUrl(summary?.link);
  const copy = PROGRAM_COPY[program];
  const youGet = useYouGet(program);
  const pitch = isAllirun ? 'Join my ALLI RUN team: walk, run and earn. Sign up with my link:' : `Join me on ALLI — ${copy.friendGets.toLowerCase()}.`;
  const message = url ? inviteMessage(url, pitch) : '';
  const label = isAllirun ? (username ? `@${username}` : '') : summary?.code ?? '…';

  const copyLink = () => url && void Clipboard.setStringAsync(url).then(() => toast('Invite link copied', 'ok'));
  const shareSheet = () => {
    if (!url) return;
    Share.share({ message, url, title: 'Join my ALLI RUN team' }).catch(() => copyLink());
  };
  const saveImage = async () => {
    if (!url) return;
    setSaving(true);
    try {
      await saveQrImage({ containerId: QR_ID, username: username ?? summary?.code ?? 'alli', url });
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader eyebrow={isAllirun ? 'ALLI RUN team' : 'Pick a program'} title="Invite friends" back />

      {isAllirun ? null : (
        <Segmented options={PROGRAM_ORDER.filter((p) => !hub || hub.programs.some((x) => x.program === p)).map((p) => ({ value: p, label: LABEL[p] }))} value={program} onChange={setProgram} />
      )}

      {hub && !url ? (
        <Card tone="accent" style={styles.needName}>
          <Icon name="profile" size={28} color={colors.accent} />
          <Text variant="heading" center>
            Choose your username first
          </Text>
          <Text variant="body" color={colors.textDim} center>
            Your username is your invite link and QR code. Pick one and they appear here.
          </Text>
          <Button label="Choose username" onPress={() => router.push('/account/username')} />
        </Card>
      ) : (
        <>
          <View style={styles.qrWrap}>
            <View nativeID={QR_ID} style={styles.qr}>
              {url ? <QRCode value={url} size={196} color="#181A20" backgroundColor="#FFFFFF" ecl="H" /> : <View style={styles.qrEmpty} />}
              <View style={styles.qrLogo}>
                <Logo size={40} />
              </View>
            </View>
            <Text style={styles.code}>{label || '…'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Copy invite link" onPress={copyLink} hitSlop={6}>
              <Text variant="data" color={colors.textDim} selectable>
                {url ? displayInviteUrl(url) : ''}
              </Text>
            </Pressable>
          </View>

          <View style={styles.actions}>
            <Button label="Copy link" icon={<Icon name="copy" size={18} color={colors.onPrimary} />} disabled={!url} onPress={copyLink} style={styles.flex} />
            <Button label="Share…" variant="secondary" disabled={!url} onPress={shareSheet} style={styles.flex} />
          </View>
          {canSaveQrImage ? (
            <Button label="Save QR image" variant="outline" loading={saving} disabled={!url} onPress={() => void saveImage()} style={styles.save} />
          ) : null}

          <Text variant="captionStrong" color={colors.textDim} style={styles.sendTo}>
            Send it on
          </Text>
          <View style={styles.targets}>
            {SHARE_TARGETS.filter((t) => t.target !== 'messenger' || Platform.OS !== 'web' || isPhoneBrowser()).map((t) => (
              <Pressable
                key={t.target}
                accessibilityRole="button"
                accessibilityLabel={`Share on ${t.label}`}
                disabled={!url}
                onPress={() => url && void Linking.openURL(shareUrl(t.target, url, message))}
                style={({ pressed }) => [styles.target, pressed && styles.pressed]}
              >
                <View style={[styles.badge, { backgroundColor: t.color }]}>
                  <Text style={styles.badgeText}>{t.glyph}</Text>
                </View>
                <Text variant="label" color={colors.textDim} numberOfLines={1}>
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Card style={styles.lines}>
        <Row label="Your friend gets" value={isAllirun ? 'A free BNB Smart Chain wallet' : copy.friendGets} />
        <Row label="You get" value={youGet} valueColor={colors.accent} />
      </Card>
      <Text variant="caption" color={colors.textFaint} style={styles.note}>
        {isAllirun
          ? 'Friends who sign up through your link or QR code join your team directly under you, and stay there. Your link never expires.'
          : `Opening the link takes your friend to sign-in with this code filled in. Joining adds them to your ${LABEL[program]} team only.`}
      </Text>
      <Disclaimer />
    </Screen>
  );
}

/** Messenger has no web share page: offer it only where its app can open (a phone). */
function isPhoneBrowser(): boolean {
  const ua = (globalThis as unknown as { navigator?: { userAgent?: string } }).navigator?.userAgent ?? '';
  return /Android|iPhone|iPad|iPod/i.test(ua);
}

const styles = themed(() => ({
  flex: { flex: 1 },
  needName: { alignItems: 'center', gap: spacing.md, marginVertical: spacing.xl, paddingVertical: spacing.xl },
  qrWrap: { alignItems: 'center', gap: 6, marginTop: spacing.xl, marginBottom: spacing.lg },
  qr: {
    padding: 18,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  qrEmpty: { width: 196, height: 196 },
  qrLogo: { position: 'absolute', padding: 4, borderRadius: 12, backgroundColor: '#FFFFFF' },
  code: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.sm },
  save: { marginTop: spacing.sm },
  sendTo: { marginTop: spacing.xl, marginBottom: spacing.sm },
  targets: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  target: { width: '25%', alignItems: 'center', gap: 6, paddingVertical: 4, borderRadius: radius.md },
  pressed: { opacity: 0.6 },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 20, color: '#FFFFFF' },
  lines: { marginTop: spacing.xl, gap: 2 },
  note: { marginTop: spacing.md },
}));
