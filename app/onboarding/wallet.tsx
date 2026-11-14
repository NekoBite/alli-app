import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Wallet } from 'ethers';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Burst, Button, Card, Icon, Pill, Screen, ShoeMedal, Text, toast } from '@/components';
import { isAllirun } from '@/config/env';
import { useAuthStore } from '@/features/auth/store';
import { SHOE_ORDER, SHOES } from '@/features/run/shoes';
import { useWalletStore } from '@/features/wallet/store';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { saveWalletAddress } from '@/services/api/allirun';
import { showAlert } from '@/utils/alert';
import { shortAddress } from '@/utils/format';

/** 1.3 Wallet ready — shown once, straight after the sign-in that created the account. */
export default function WalletReadyScreen() {
  useTheme();
  return isAllirun ? <BrowserWalletReady /> : <DeviceWalletReady />;
}

function DeviceWalletReady() {
  const account = useWalletStore((s) => s.account);
  const load = useWalletStore((s) => s.load);
  const finish = useAuthStore((s) => s.finishOnboarding);

  useEffect(() => {
    if (!account) void load();
  }, [account, load]);

  const copy = async () => {
    if (!account) return;
    await Clipboard.setStringAsync(account.address);
    toast('Address copied', 'ok');
  };

  const leather = SHOES.leather;
  const top = SHOES[SHOE_ORDER[SHOE_ORDER.length - 1] ?? 'leather'];

  const done = (backup: boolean) => {
    finish();
    // Leaving the protected group swaps the stack to the tabs; the wallet tab carries the
    // recovery-phrase banner until a backup is confirmed.
    if (backup) setTimeout(() => router.push('/(tabs)/wallet'), 0);
  };

  return (
    <Screen
      footer={
        <View style={styles.pair}>
          <Button label="Back up now" variant="secondary" onPress={() => done(true)} style={styles.flex} />
          <Button label="Let’s go" onPress={() => done(false)} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.hero}>
        <Burst icon="check" size={96} />
        <Text variant="titleLarge" center>
          Your wallet is ready
        </Text>
        <Text variant="subtitle" color={colors.textDim} center>
          We created a BNB Smart Chain wallet for you. Keys are held in this device’s secure
          keychain.
        </Text>
      </View>

      <Card tone="hero" style={styles.block}>
        <Text variant="label" color={colors.textFaint}>
          Wallet address
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy wallet address"
          onPress={() => void copy()}
          style={styles.addressRow}
        >
          <Text style={styles.address}>{account ? shortAddress(account.address, 6, 4) : '…'}</Text>
          <Pill label="Copy" color={colors.textDim} />
        </Pressable>
      </Card>

      <Card tone="hero" style={styles.block}>
        <Text variant="label" color={colors.textFaint}>
          Welcome gift
        </Text>
        <View style={styles.gift}>
          <ShoeMedal tier="leather" size={56} />
          <View style={styles.flex}>
            <Text variant="bodyStrong" style={styles.giftTitle}>
              {leather.name} NFT shoe
            </Text>
            <Text variant="caption" color={colors.textDim}>
              ×{leather.rewardMultiplier.toFixed(1)} reward multiplier · Tier 1 of {SHOE_ORDER.length}
            </Text>
          </View>
          <Pill label="Free" color={colors.ok} />
        </View>
        <Text variant="caption" color={colors.textFaint}>
          Higher tiers multiply the daily reward up to {top.rewardMultiplier}×.
        </Text>
      </Card>

      <Card tone="warn" style={styles.notice}>
        <Icon name="warning" size={20} color={colors.warn} />
        <Text variant="caption" color={colors.textDim} style={styles.flex}>
          Back up your recovery phrase before you hold real value. Lose the phone, lose the wallet.
        </Text>
      </Card>
    </Screen>
  );
}

type BrowserWallet = { address: string; phrase: string; key: string };

function makeBrowserWallet(): BrowserWallet | Error {
  try {
    const w = Wallet.createRandom();
    return { address: w.address, phrase: w.mnemonic?.phrase ?? '', key: w.privateKey };
  } catch (e) {
    return e as Error;
  }
}

/**
 * The live site's version of 1.3: the wallet is made here, in this browser, and only its public
 * address is sent to the server. The recovery phrase and private key are shown once and never
 * stored anywhere, because a web page has no keychain to hold them in.
 */
function BrowserWalletReady() {
  const finish = useAuthStore((s) => s.finishOnboarding);
  const refreshUser = useAuthStore((s) => s.refreshUser);
  // Made once, when the screen opens. Never written to storage.
  const [made] = useState(makeBrowserWallet);
  const [wallet, setWallet] = useState<BrowserWallet | null>(made instanceof Error ? null : made);
  const [shown, setShown] = useState({ phrase: false, key: false });
  const [backedUp, setBackedUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>(made instanceof Error ? made.message : undefined);

  const copy = async (what: keyof BrowserWallet) => {
    if (!wallet) return;
    await Clipboard.setStringAsync(wallet[what]);
    if (what !== 'address') setBackedUp(true);
    toast(
      what === 'address' ? 'Wallet address copied' : `${what === 'key' ? 'Private key' : 'Recovery phrase'} copied. Keep it somewhere safe.`,
      'ok',
    );
  };

  const reveal = (what: 'phrase' | 'key') => {
    setBackedUp(true);
    setShown((s) => ({ ...s, [what]: !s[what] }));
  };

  const save = async () => {
    if (!wallet) return;
    setSaving(true);
    setError(undefined);
    try {
      await saveWalletAddress(wallet.address);
      setWallet(null);
      await refreshUser();
      finish();
    } catch (e) {
      setSaving(false);
      setError((e as Error).message);
    }
  };

  const go = () => {
    if (backedUp) return void save();
    showAlert(
      'Back up first?',
      'You have not looked at or copied your recovery phrase or private key. We cannot recover them for you.',
      [
        { text: 'Back up now', style: 'cancel', onPress: () => setShown({ phrase: true, key: true }) },
        { text: 'Continue anyway', onPress: () => void save() },
      ],
    );
  };

  const secret = (what: 'phrase' | 'key', label: string) => (
    <Card tone="hero" style={styles.block}>
      <View style={styles.addressRow}>
        <Text variant="label" color={colors.textFaint}>
          {label}
        </Text>
        <View style={styles.pair}>
          <Pressable accessibilityRole="button" onPress={() => reveal(what)}>
            <Pill label={shown[what] ? 'Hide' : 'Show'} color={colors.textDim} />
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => void copy(what)}>
            <Pill label="Copy" color={colors.textDim} />
          </Pressable>
        </View>
      </View>
      <Text style={styles.secret} selectable={shown[what]}>
        {wallet ? (shown[what] ? wallet[what] : '••••••••••••') : '…'}
      </Text>
    </Card>
  );

  return (
    <Screen
      footer={
        <View style={styles.pair}>
          <Button
            label="Back up now"
            variant="secondary"
            onPress={() => {
              setBackedUp(true);
              setShown({ phrase: true, key: true });
            }}
            style={styles.flex}
          />
          <Button label="Let’s go" loading={saving} disabled={!wallet} onPress={go} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.hero}>
        <Burst icon="check" size={96} />
        <Text variant="titleLarge" center>
          Your wallet is ready
        </Text>
        <Text variant="subtitle" color={colors.textDim} center>
          We created a BNB Smart Chain wallet for you. The keys were made on this device and were never
          sent to us.
        </Text>
      </View>

      <Card tone="hero" style={styles.block}>
        <Text variant="label" color={colors.textFaint}>
          Wallet address
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Copy wallet address" onPress={() => void copy('address')} style={styles.addressRow}>
          <Text style={styles.address}>{wallet ? shortAddress(wallet.address, 6, 4) : 'Creating your wallet…'}</Text>
          <Pill label="Copy" color={colors.textDim} />
        </Pressable>
      </Card>

      {secret('phrase', 'Recovery phrase (12 words)')}
      {secret('key', 'Private key')}

      <Card tone="warn" style={styles.notice}>
        <Icon name="warning" size={20} color={colors.warn} />
        <Text variant="caption" color={colors.textDim} style={styles.flex}>
          Write down your recovery phrase and private key and keep them somewhere safe. We do not keep a
          copy and cannot recover them. Anyone who has them controls the wallet.
        </Text>
      </Card>
      {error ? (
        <Text variant="caption" color={colors.danger} center>
          {error}
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = themed(() => ({
  secret: { fontFamily: fonts.address, fontSize: 14, lineHeight: 21, color: colors.text },
  flex: { flex: 1 },
  hero: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xl },
  block: { gap: spacing.sm, marginBottom: spacing.md },
  addressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  address: { fontFamily: fonts.semiBold, fontSize: 17, color: colors.text },
  gift: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  giftTitle: { fontSize: 17 },
  notice: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  pair: { flexDirection: 'row', gap: 10 },
}));
