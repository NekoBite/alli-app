import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Button, Card, EmptyState, Field, KeyValueCard, ListRow, Screen, ScreenHeader, SectionHeader, Segmented, Text, toast } from '@/components';
import { accountApi, type AlliEntry, type AlliOwnWallet, type AlliWithdrawalInfo, type Withdrawal } from '@/services/api';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';
import { formatToken, shortAddress } from '@/utils/format';

type Tab = 'deposit' | 'withdraw';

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

const ENTRY_LABEL: Record<AlliEntry['kind'], string> = {
  swap: 'Swapped from stars',
  legacy_import: 'From your AURA RUN account',
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  withdrawal_reversal: 'Withdrawal refunded',
};
const newKey = () => `alli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Wallet › ALLI: the ALLI held in ALLI Run, one balance from two sources — swapped from stars, and deposited as the
 * ALLI token to the member's deposit address (the same one as USDT) — and sending it to the member's own wallet on BNB
 * Smart Chain. Every ALLI withdrawal is reviewed by the ALLI Run team, then the hot wallet pays it.
 */
export default function AlliScreen() {
  useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'deposit' ? 'deposit' : 'withdraw');
  const [info, setInfo] = useState<AlliWithdrawalInfo | null>(null);
  const [list, setList] = useState<Withdrawal[]>([]);
  const [history, setHistory] = useState<AlliEntry[]>([]);
  const [own, setOwn] = useState<AlliOwnWallet | null>(null);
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
      // The history and the own-wallet read are extras: the page works without them.
      accountApi
        .alliHistory?.()
        .then(setHistory)
        .catch(() => undefined);
      accountApi
        .alliOwnWallet?.()
        .then(setOwn)
        .catch(() => undefined);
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
  // Free tier: only the ALLI they deposited themselves may leave (the server checks it too).
  const max = info ? Math.min(Number(info.balance), info.ownLimit != null ? Number(info.ownLimit) : Infinity) : 0;
  const valid =
    !!info && /^0x[0-9a-fA-F]{40}$/.test(address.trim()) && Number.isFinite(n) && n >= Number(info.min) && n > Number(info.fee) && n <= max;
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
            ALLI balance · BEP-20
          </Text>
          <Text style={styles.big}>{alli(info.balance)}</Text>
          <View style={styles.sources}>
            <View style={styles.source}>
              <Text variant="caption" color={colors.textDim}>
                From stars
              </Text>
              <Text variant="bodyStrong">{alli(info.fromStars)}</Text>
            </View>
            <View style={styles.source}>
              <Text variant="caption" color={colors.textDim}>
                Deposited
              </Text>
              <Text variant="bodyStrong">{alli(info.deposited)}</Text>
            </View>
          </View>
          <Text variant="caption" color={colors.textDim}>
            Your balance is both together, less what you have withdrawn.
          </Text>
          <Button label="Swap more stars" size="sm" variant="secondary" onPress={() => router.push('/run/stars')} />
        </Card>

        {own?.walletAddress ? (
          <Card style={styles.own}>
            <ListRow
              icon="wallet"
              title="Your own wallet"
              subtitle={shortAddress(own.walletAddress, 6, 4)}
              value={own.wallet != null ? alli(own.wallet) : '—'}
              valueSub="on chain"
            />
            <Text variant="caption" color={colors.textDim}>
              {own.wallet != null && Number(own.wallet) > 0
                ? 'This ALLI is in your own wallet and is not part of your ALLI balance above. To add it, send it to your deposit address.'
                : 'ALLI in your own wallet stays yours. To add ALLI to your balance above, send it to your deposit address.'}
            </Text>
            {tab !== 'deposit' ? <Button label="Show my deposit address" size="sm" variant="secondary" onPress={() => setTab('deposit')} /> : null}
          </Card>
        ) : null}

        <Segmented<Tab>
          options={[
            { value: 'deposit', label: 'Deposit' },
            { value: 'withdraw', label: 'Withdraw' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'deposit' ? <Deposit info={info} /> : null}
        {tab === 'withdraw' ? (
          <>
            <SectionHeader title="Withdraw to your wallet" />
            {!info.enabled ? (
              <Text variant="body" color={colors.warn}>
                ALLI withdrawals are not open at the moment. Your ALLI stays safe in your ALLI Run balance.
              </Text>
            ) : !info.allowed ? (
              <Text variant="body" color={colors.warn}>
                Buy a membership to withdraw ALLI. Until then, ALLI from stars stays in your ALLI Run balance.
              </Text>
            ) : info.ownLimit != null ? (
              <Text variant="body" color={colors.warn}>
                Until you buy a membership you can withdraw only ALLI you deposited yourself: up to {alli(info.ownLimit)} now.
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
              right={<Button label="Max" variant="ghost" size="sm" onPress={() => setAmount(String(max))} />}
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
          </>
        ) : null}

        {history.length ? (
          <>
            <SectionHeader title="ALLI history" />
            <Card style={styles.list}>
              {history.map((e) => {
                const out = e.kind === 'withdrawal';
                return (
                  <ListRow
                    key={e.id}
                    icon={e.kind === 'deposit' ? 'download' : out ? 'upload' : e.kind === 'swap' ? 'starFill' : 'coins'}
                    title={e.kind === 'swap' && e.stars ? `${ENTRY_LABEL.swap} (${e.stars} ★)` : ENTRY_LABEL[e.kind]}
                    subtitle={`${new Date(e.createdAt).toLocaleDateString()}${e.txHash ? ` · ${shortAddress(e.txHash, 6, 4)}` : ''}`}
                    value={`${out ? '−' : '+'}${alli(e.amount)}`}
                    valueColor={out ? colors.text : colors.ok}
                    valueSub={`${alli(e.balanceAfter)} after`}
                  />
                );
              })}
            </Card>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

/** Deposit ALLI: the member's deposit address (the same one as USDT), as a QR code and as text to copy. */
function Deposit({ info }: { info: AlliWithdrawalInfo }) {
  if (!info.depositAddress) {
    return <EmptyState title="ALLI deposits are not open yet" body="Your deposit address appears here once ALLI deposits are switched on." />;
  }
  const address = info.depositAddress;
  return (
    <View style={styles.stack}>
      <Card style={styles.qr}>
        <View style={styles.qrBox}>
          <QRCode value={address} size={180} />
        </View>
        <Text variant="address" center selectable>
          {address}
        </Text>
        <Button
          label="Copy address"
          variant="outline"
          onPress={() => void Clipboard.setStringAsync(address).then(() => toast('Deposit address copied'))}
        />
      </Card>
      {info.alliToken ? (
        <KeyValueCard
          lines={[
            { label: 'Token', value: 'ALLI (BEP-20)' },
            { label: 'Contract', value: shortAddress(info.alliToken, 6, 4) },
            { label: 'Network', value: 'BNB Smart Chain' },
          ]}
        />
      ) : null}
      <Text variant="caption" color={colors.textDim}>
        Send ALLI on BNB Smart Chain (BEP-20) to this address. It is your own deposit address, the same one you use for
        USDT. The ALLI is added to your ALLI balance once the transfer has enough confirmations, usually within a few
        minutes. Other tokens or networks are lost.
      </Text>
    </View>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  hero: { gap: spacing.sm, alignItems: 'flex-start' },
  big: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 42, color: colors.text, letterSpacing: -0.6 },
  sources: { flexDirection: 'row', gap: spacing.xl },
  own: { gap: spacing.sm, alignItems: 'flex-start' },
  source: { gap: 2 },
  qr: { alignItems: 'center', gap: spacing.lg },
  qrBox: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: '#FFFFFF' },
  list: { gap: spacing.lg },
  row: { gap: spacing.xs },
}));
