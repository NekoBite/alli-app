import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';

import {
  Button,
  Card,
  Chips,
  KeyValueCard,
  Pill,
  Screen,
  ScreenHeader,
  Text,
  toast,
  comingSoon,
} from '@/components';
import { isAllirun } from '@/config/env';
import { starsToAlli } from '@/features/run/rewards';
import { runApi, type StarSwapInfo } from '@/services/api';
import { useRunStore } from '@/features/run/store';
import { useWalletStore } from '@/features/wallet/store';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { formatStars, formatToken } from '@/utils/format';

type Preset = '25' | '50' | 'max';

/** 2.6 Exchange stars — stars to ALLI at the published rate; the server signs the payout. */
function StarsScreen() {
  useTheme();
  const { profile, exchanging, exchangeStars } = useRunStore();
  const account = useWalletStore((state) => state.account);
  const loadWallet = useWalletStore((state) => state.load);
  const [amount, setAmount] = useState('');
  const [preset, setPreset] = useState<Preset | null>(null);

  useEffect(() => {
    if (!account) void loadWallet();
  }, [account, loadWallet]);

  const balance = Math.floor(profile.starsBalance);
  const stars = Number(amount);
  const whole = Number.isInteger(stars) && stars > 0;
  const error = !amount
    ? null
    : !whole
      ? 'Exchange whole stars.'
      : stars > profile.starsBalance
        ? `You hold ${formatStars(profile.starsBalance)} ★.`
        : null;

  const pick = (p: Preset) => {
    setPreset(p);
    const n = p === 'max' ? balance : Math.floor((balance * Number(p)) / 100);
    setAmount(n > 0 ? String(n) : '');
  };

  const exchange = async () => {
    if (!account) return;
    try {
      const { alli } = await exchangeStars(stars, account.address);
      toast(`${formatToken(alli, 'ALLI')} on its way to your wallet`, 'ok');
      router.replace('/(tabs)/wallet');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <Screen
      footer={
        <>
          <Button
            label={whole && !error ? `Exchange ${formatStars(stars)} ★` : 'Exchange'}
            loading={exchanging}
            disabled={!whole || !!error || !account}
            onPress={() => void exchange()}
          />
          {!account ? (
            <Text variant="caption" color={colors.warn} center>
              No wallet address yet, so there is nowhere for the ALLI to land.
            </Text>
          ) : null}
        </>
      }
    >
      <ScreenHeader eyebrow="Stars → ALLI" title="Exchange stars" back />

      <Card style={styles.gap}>
        <View style={styles.rowBetween}>
          <Text variant="label" color={colors.textFaint}>
            You exchange
          </Text>
          <Text variant="data" color={colors.textFaint}>
            Balance {formatStars(profile.starsBalance)} ★
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <TextInput
            value={amount}
            onChangeText={(t) => {
              setPreset(null);
              setAmount(t.replace(/[^\d]/g, ''));
            }}
            placeholder="0"
            placeholderTextColor={colors.textFaint}
            keyboardType="number-pad"
            style={styles.amount}
            accessibilityLabel="Stars to exchange"
          />
          <Pill label="★ Stars" color={colors.textDim} />
        </View>
        <Chips
          options={[
            { value: '25', label: '25%' },
            { value: '50', label: '50%' },
            { value: 'max', label: 'Max' },
          ]}
          value={preset}
          onChange={pick}
        />
        {error ? (
          <Text variant="caption" color={colors.warn}>
            {error}
          </Text>
        ) : null}
      </Card>

      <View style={styles.arrowWrap}>
        <View style={styles.arrow}>
          <Text variant="bodyStrong" color={colors.accent}>
            ↓
          </Text>
        </View>
      </View>

      <Card tone="hero" style={styles.gap}>
        <Text variant="label" color={colors.textFaint}>
          You receive
        </Text>
        <View style={styles.rowBetween}>
          <Text style={[styles.amount, styles.receive]} numberOfLines={1}>
            {formatToken(starsToAlli(whole ? stars : 0))}
          </Text>
          <Pill label="ALLI" />
        </View>
      </Card>

      <View style={styles.details}>
        <KeyValueCard
          lines={[
            { label: 'Rate', value: `1 ★ = ${formatToken(starsToAlli(1))} ALLI` },
            { label: 'Network fee', value: 'Covered by ALLI' },
            { label: 'Arrives', value: 'Wallet · after confirmation' },
          ]}
        />
      </View>
      <Text variant="caption" color={colors.textFaint} style={styles.note}>
        Stars are burned first; the server then signs a one-time voucher and the RewardClaim contract
        pays the ALLI. The transfer shows in Wallet activity.
      </Text>
    </Screen>
  );
}

const styles = themed(() => ({
  gap: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  amount: { flex: 1, fontFamily: fonts.bold, fontSize: 40, lineHeight: 48, color: colors.text, padding: 0 },
  receive: { color: colors.accent },
  arrowWrap: { alignItems: 'center', marginVertical: -6, zIndex: 1 },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: { marginTop: 14 },
  note: { marginTop: spacing.md },
  notice: { gap: spacing.xs, marginBottom: spacing.md },
}));

const newKey = () => `swap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * The live ALLI APP site: stars are swapped for ALLI held in the ALLI APP balance, at the rate the team sets
 * (1 star = the star's USD value of ALLI). Wallet › ALLI sends it to the member's own wallet.
 */
function SwapScreen() {
  useTheme();
  const refreshRun = useRunStore((s) => s.refresh);
  const [info, setInfo] = useState<StarSwapInfo | null>(null);
  const [error, setLoadError] = useState<string>();
  const [amount, setAmount] = useState('');
  const [preset, setPreset] = useState<Preset | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => runApi.getStarSwap?.().then(setInfo, (e: Error) => setLoadError(e.message)), []);
  useEffect(() => {
    let live = true;
    runApi.getStarSwap?.().then(
      (next) => live && setInfo(next),
      (e: Error) => live && setLoadError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);

  const balance = Math.floor(info?.stars ?? 0);
  const stars = Number(amount);
  const whole = Number.isInteger(stars) && stars > 0;
  const problem = !info
    ? null
    : !info.enabled
      ? null
      : !amount
        ? null
        : !whole
          ? 'Swap whole stars.'
          : stars > balance
            ? `You have ${formatStars(balance)} ★.`
            : stars < info.minStars
              ? `Swap at least ${formatStars(info.minStars)} ★.`
              : null;
  const ready = !!info?.enabled && whole && !problem;

  const pick = (p: Preset) => {
    setPreset(p);
    const n = p === 'max' ? balance : Math.floor((balance * Number(p)) / 100);
    setAmount(n > 0 ? String(n) : '');
  };

  const swap = async () => {
    const run = runApi.swapStars;
    if (!run || !ready) return;
    setBusy(true);
    try {
      const r = await run(stars, newKey());
      toast(`${formatToken(r.alli, 'ALLI')} added to your ALLI balance`, 'ok');
      setAmount('');
      setPreset(null);
      await Promise.all([load(), refreshRun()]);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <Button
          label={ready ? `Swap ${formatStars(stars)} ★` : 'Swap'}
          loading={busy}
          disabled={!ready}
          onPress={() => void swap()}
        />
      }
    >
      <ScreenHeader eyebrow="Stars → ALLI" title="Swap stars" back />

      {error ? (
        <Text variant="caption" color={colors.danger}>
          {error}
        </Text>
      ) : null}
      {info && !info.enabled ? (
        <Card tone="warn" style={styles.notice}>
          <Text variant="bodyStrong">The swap opens soon</Text>
          <Text variant="caption" color={colors.textDim}>
            Keep collecting stars: each one is worth {info.starValue ? `${formatToken(info.starValue)} USD` : 'its value'} of ALLI once the ALLI APP team opens
            the swap.
          </Text>
        </Card>
      ) : null}

      <Card style={styles.gap}>
        <View style={styles.rowBetween}>
          <Text variant="label" color={colors.textFaint}>
            You swap
          </Text>
          <Text variant="data" color={colors.textFaint}>
            Balance {formatStars(balance)} ★
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <TextInput
            value={amount}
            onChangeText={(t) => {
              setPreset(null);
              setAmount(t.replace(/[^\d]/g, ''));
            }}
            placeholder="0"
            placeholderTextColor={colors.textFaint}
            keyboardType="number-pad"
            editable={!!info?.enabled}
            style={styles.amount}
            accessibilityLabel="Stars to swap"
          />
          <Pill label="★ Stars" color={colors.textDim} />
        </View>
        <Chips
          options={[
            { value: '25', label: '25%' },
            { value: '50', label: '50%' },
            { value: 'max', label: 'Max' },
          ]}
          value={preset}
          onChange={pick}
        />
        {problem ? (
          <Text variant="caption" color={colors.warn}>
            {problem}
          </Text>
        ) : null}
      </Card>

      <View style={styles.arrowWrap}>
        <View style={styles.arrow}>
          <Text variant="bodyStrong" color={colors.accent}>
            ↓
          </Text>
        </View>
      </View>

      <Card tone="hero" style={styles.gap}>
        <Text variant="label" color={colors.textFaint}>
          You receive
        </Text>
        <View style={styles.rowBetween}>
          <Text style={[styles.amount, styles.receive]} numberOfLines={1}>
            {formatToken((whole ? stars : 0) * (info?.alliPerStar ?? 0))}
          </Text>
          <Pill label="ALLI" />
        </View>
      </Card>

      <View style={styles.details}>
        <KeyValueCard
          lines={[
            { label: 'Rate', value: info?.enabled ? `1 ★ = ${formatToken(info.alliPerStar)} ALLI` : 'Set when the swap opens' },
            { label: 'One star is worth', value: info ? `${formatToken(info.starValue)} USD of ALLI` : '—' },
            { label: 'Your ALLI balance', value: info ? `${formatToken(info.alliBalance)} ALLI` : '—' },
          ]}
        />
      </View>
      <Text variant="caption" color={colors.textFaint} style={styles.note}>
        The ALLI is held in your ALLI APP account. Send it to your own wallet from Wallet › ALLI.
      </Text>
      <Button label="Withdraw ALLI" variant="secondary" onPress={() => router.push('/wallet/alli')} />
    </Screen>
  );
}

export default isAllirun
  ? SwapScreen
  : comingSoon(StarsScreen, {
      title: 'Exchange stars',
      blurb: 'Swap your stars for ALLI on BNB Smart Chain.',
    });
