import { Pressable, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Logo, Text } from '@/components';
import { displayInviteUrl } from '@/features/referrals/share';
import { colors, fonts, radius, spacing, themed } from '@/theme';

type Props = {
  /** The absolute invite URL, or null while there is no username yet. */
  url: string | null;
  /** The handle under the code: "@somchai" on the live site, the program code elsewhere. */
  label: string;
  /**
   * The view the code is drawn in. "Save QR image" on the web finds the `<svg>` through it, so two codes on one
   * screen must not share an id.
   */
  nativeID?: string;
  onPress?: () => void;
};

/**
 * The invite QR code as one block: the code with the mark in the middle, the handle, and the link in small type
 * (tap to copy, where the caller wired it). Shared by the share screen and the referral hub, so a code scanned from
 * either place is the same code.
 */
export function InviteQr({ url, label, nativeID, onPress }: Props) {
  return (
    <View style={styles.wrap}>
      <View nativeID={nativeID} style={styles.qr}>
        {url ? <QRCode value={url} size={180} color="#181A20" backgroundColor="#FFFFFF" ecl="H" /> : <View style={styles.empty} />}
        <View style={styles.logo}>
          <Logo size={36} />
        </View>
      </View>
      <Text style={styles.label}>{label || '…'}</Text>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={onPress ? 'Copy invite link' : undefined}
        disabled={!onPress}
        onPress={onPress}
        hitSlop={6}
      >
        <Text variant="data" color={colors.textDim} selectable>
          {url ? displayInviteUrl(url) : 'Choose a username to get your link'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { alignItems: 'center', gap: 6 },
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
  empty: { width: 180, height: 180 },
  logo: { position: 'absolute', padding: 4, borderRadius: 12, backgroundColor: '#FFFFFF' },
  label: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 30, color: colors.text },
}));
