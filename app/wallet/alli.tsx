import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, EmptyState, Field, KeyValueCard, ListRow, Screen, ScreenHeader, SectionHeader, Text, toast } from '@/components';
import { accountApi, type AlliWithdrawalInfo, type Withdrawal } from '@/services/api';
import { colors, fonts, spacing, themed, useTheme } from '@/theme';
import { formatToken } from '@/utils/format';

const STATUS_LABEL: Record<Withdrawal['status'], string> = {
  pending_review: 'Waiting for review',
  approved: 'Approved, sending soon',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Failed, refunded',
  rejected: 'Not approved, refunded',
  cancelled: 'Cancelled',
};

const alli = (s: string | number) => `${formatToken(Number(s))} ALLI`;
const newKey = () => `alli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Wallet › ALLI: the ALLI held in ALLI Run (from swapping stars), and sending it to the member's own wallet as the
 * ALLI token on BNB Smart Chain. Every ALLI withdrawal is reviewed by the ALLI Run team, then the hot wallet pays it.
 */
export default function AlliScreen() {
  useTheme();
  const router = useRouter();
  const [info, setInfo] = useState<AlliWithdrawalInfo | null>(null);
  const [list, setList] = useState<Withdrawal[]>([]);
  const [failed, setFailed] = useState<string>();
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingKey = useRef(newKey());

  const load = useCallback(async () => {
    try {
      const [i, w] = await Promise.all([accountApi.alliWithdrawalInfo(), accountApi.alliWithdrawals()]);
      setInfo(i);
      setList(w);
      setAddress((a) => a || i.walletAddress || '');
      setFailed(undefined);
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const n = Number(amount);
  const valid =
    !!info && /^0x[0-9a-fA-F]{40}$/.test(address.trim()) && Number.isFinite(n) && n >= Number(info.min) && n > Number(info.fee) && n <= Number(info.balance);
  const canWithdraw = !!info?.enabled && info.allowed;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await accountApi.requestAlliWithdrawal(address.trim(), amount.trim(), pendingKey.current);
      pendingKey.current = newKey();
      setAmount('');
      toast('ALLI withdrawal requested. It is reviewed before it is sent.');
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    try {
      await accountApi.cancelWithdrawal(id);
      toast('Withdrawal cancelled. The ALLI is back in your balance.');
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  if (!info) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Held in ALLI Run" title="ALLI" back />
        <EmptyState
          title={failed ? 'Could not load your ALLI' : 'Loading'}
          body={failed ?? 'Your ALLI balance and withdrawals.'}
          actionLabel={failed ? 'Try again' : undefined}
          onAction={failed ? () => void load() : undefined}
        />
      </Screen>
    );
  }

  return (
    <Screen onRefresh={() => void load()}>
      <ScreenHeader eyebrow="Held in ALLI Run" title="ALLI" back />
      <View style={styles.stack}>
        <Card tone="hero" style={styles.hero}>
          <Text variant="label" color={colors.textFaint}>
            ALLI balance · from stars
          </Text>
          <Text style={styles.big}>{alli(info.balance)}</Text>
          <Button label="Swap more stars" size="sm" variant="secondary" onPress={() => router.push('/run/stars')} />
        </Card>

        <SectionHeader title="Withdraw to your wallet" />
        {!info.enabled ? (
          <Text variant="body" color={colors.warn}>
            ALLI withdrawals are not open at the moment. Your ALLI stays safe in your ALLI Run balance.
          </Text>
        ) : !info.allowed ? (
          <Text variant="body" color={colors.warn}>
            Buy a membership to withdraw ALLI. Until then, ALLI from stars stays in your ALLI Run balance.
          </Text>
        ) : null}
        <Field
          label="To (your BNB Smart Chain address)"
          icon="wallet"
          mono
          value={address}
          onChangeText={setAddress}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="0x…"
        />
        <Field
          label="Amount (ALLI)"
          icon="coins"
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder={`At least ${formatToken(Number(info.min))}`}
          error={error}
          right={<Button label="Max" variant="ghost" size="sm" onPress={() => setAmount(String(Number(info.balance)))} />}
        />
        <KeyValueCard
          lines={[
            { label: 'Minimum', value: alli(info.min) },
            { label: 'Fee', value: alli(info.fee) },
            { label: 'Daily limit', value: Number(info.dailyLimit) > 0 ? alli(info.dailyLimit) : 'None' },
            { label: 'Network', value: 'BNB Smart Chain (BEP-20)' },
          ]}
          total={{ label: 'You receive', value: valid ? alli(n - Number(info.fee)) : '—' }}
        />
        <Button label="Request ALLI withdrawal" loading={busy} disabled={!canWithdraw || !valid || busy} onPress={() => void submit()} />
        <Text variant="caption" color={colors.textDim}>
          The ALLI leaves your balance when you ask. The ALLI Run team reviews each request, then it is sent to your address
          as the ALLI token. You can cancel while it waits for review; a rejected or failed withdrawal is refunded in full.
        </Text>

        {list.length ? (
          <>
            <SectionHeader title="Your ALLI withdrawals" />
            <Card style={styles.list}>
              {list.map((x) => (
                <View key={x.id} style={styles.row}>
                  <ListRow
                    icon="upload"
                    title={alli(x.netAmount)}
                    subtitle={`${STATUS_LABEL[x.status]} · ${new Date(x.createdAt).toLocaleDateString()}`}
                    value={`${x.toAddress.slice(0, 6)}…${x.toAddress.slice(-4)}`}
                  />
                  {x.reason ? (
                    <Text variant="caption" color={colors.danger}>
                      {x.reason}
                    </Text>
                  ) : null}
                  {x.status === 'pending_review' ? <Button label="Cancel" variant="ghost" size="sm" onPress={() => void cancel(x.id)} /> : null}
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  hero: { gap: spacing.sm, alignItems: 'flex-start' },
  big: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 42, color: colors.text, letterSpacing: -0.6 },
  list: { gap: spacing.lg },
  row: { gap: spacing.xs },
}));
