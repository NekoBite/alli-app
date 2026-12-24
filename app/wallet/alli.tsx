import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { Button, Card, ConfirmSheet, EmptyState, Field, KeyValueCard, ListRow, Screen, ScreenHeader, SectionHeader, Segmented, Text, toast } from '@/components';
import { accountApi, addressTarget, transferCounterpart, type AlliEntry, type AlliWithdrawalInfo, type MemberTransfer, type Withdrawal } from '@/services/api';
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
  transfer_in: 'Transfer received',
  transfer_out: 'Transfer sent',
  garden_stake: 'Staked in the Garden',
  garden_unstake: 'Garden trees taken out',
  garden_buyback: 'Garden trees bought back',
  garden_commission: 'Garden commission',
  garden_collect_fee: 'Collect-all fee',
  garden_sellback: 'Garden trees sold back',
};
const newKey = () => `alli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Wallet › ALLI: the ALLI held in the ALLI APP balance, one balance from two sources — swapped from stars, and deposited as the
 * ALLI token to the member's deposit address (the same one as USDT) — and sending it to the member's own wallet on BNB
 * Smart Chain. Every ALLI withdrawal is reviewed by the ALLI APP team, then the hot wallet pays it.
 */
export default function AlliScreen() {
  useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'deposit' ? 'deposit' : 'withdraw');
  const [info, setInfo] = useState<AlliWithdrawalInfo | null>(null);
  const [list, setList] = useState<Withdrawal[]>([]);
  const [history, setHistory] = useState<AlliEntry[]>([]);
  const [transfers, setTransfers] = useState<MemberTransfer[]>([]);
  const [failed, setFailed] = useState<string>();
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The address turned out to be another member's deposit address: confirm an instant transfer instead.
  const [memberSend, setMemberSend] = useState<{ username: string; address: string; amount: string } | null>(null);
  const [transfersEnabled, setTransfersEnabled] = useState(false);
  const pendingKey = useRef(newKey());

  const load = useCallback(async () => {
    try {
      const [i, w, acct] = await Promise.all([accountApi.alliWithdrawalInfo(), accountApi.alliWithdrawals(), accountApi.get()]);
      setInfo(i);
      setList(w);
      setTransfersEnabled(acct.transfers?.enabled === true);
      setFailed(undefined);
      // The history is an extra: the page works without it.
      accountApi
        .alliHistory?.()
        .then(setHistory)
        .catch(() => undefined);
      // Member-to-member ALLI transfers are their own ledger, shown beside it.
      accountApi
        .transfers('ALLI')
        .then(setTransfers)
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
  const valid = !!info && /^0x[0-9a-fA-F]{40}$/.test(address.trim()) && Number.isFinite(n) && n > 0 && n <= max;
  const canWithdraw = !!info?.enabled && info.allowed;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const to = address.trim();
    const value = amount.trim();
    try {
      // Another member's deposit address: pay it instantly instead, rather than have the withdrawal refused.
      if (transfersEnabled) {
        const lookup = await accountApi.lookupTransferRecipient(to).catch(() => null);
        if (lookup && addressTarget(lookup) === 'member') {
          if (lookup.suspended) {
            setError('That member is suspended and cannot receive transfers.');
            return;
          }
          setMemberSend({ username: lookup.username ?? '', address: to, amount: value });
          return;
        }
      }
      // Not a member's address: only the withdrawal path is left and it is not open for this member.
      if (!canWithdraw) {
        setError(info?.enabled ? 'ALLI withdrawals are not open for this member yet.' : 'ALLI withdrawals are paused at the moment. Please try again later.');
        return;
      }
      await accountApi.requestAlliWithdrawal(to, value, pendingKey.current);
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

  /** Confirmed: pay a member instantly in ALLI held in the app (no fee, no review). */
  const sendToMember = async () => {
    const plan = memberSend;
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      await accountApi.sendTransfer({ to: plan.address, currency: 'ALLI', amount: plan.amount }, pendingKey.current);
      pendingKey.current = newKey();
      setMemberSend(null);
      setAmount('');
      toast(`Sent ${plan.amount} ALLI to @${plan.username}`, 'ok');
      await load();
    } catch (e) {
      setMemberSend(null);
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
        <ScreenHeader eyebrow="Your ALLI APP balance" title="ALLI" back />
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
      <ScreenHeader eyebrow="Your ALLI APP balance" title="ALLI" back />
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
                ALLI withdrawals are not open at the moment. Your ALLI stays safe in your ALLI APP balance.
              </Text>
            ) : !info.allowed ? (
              <Text variant="body" color={colors.warn}>
                Buy a membership to withdraw ALLI. Until then, ALLI from stars stays in your ALLI APP balance.
              </Text>
            ) : info.ownLimit != null ? (
              <Text variant="body" color={colors.warn}>
                Until you have an active membership you can withdraw only ALLI you deposited yourself: up to {alli(info.ownLimit)} now.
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
            <Button label="Request ALLI withdrawal" loading={busy} disabled={!valid || busy} onPress={() => void submit()} />
            <Text variant="caption" color={colors.textDim}>
              The ALLI leaves your balance when you ask. The ALLI APP team reviews each request, then it is sent to your address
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
                const out = e.kind === 'withdrawal' || Number(e.amount) < 0;
                return (
                  <ListRow
                    key={e.id}
                    icon={e.kind === 'deposit' ? 'download' : out ? 'upload' : e.kind === 'swap' ? 'starFill' : 'coins'}
                    title={e.kind === 'swap' && e.stars ? `${ENTRY_LABEL.swap} (${e.stars} ★)` : ENTRY_LABEL[e.kind]}
                    subtitle={`${new Date(e.createdAt).toLocaleDateString()}${e.txHash ? ` · ${shortAddress(e.txHash, 6, 4)}` : ''}`}
                    value={`${out ? '−' : '+'}${alli(Math.abs(Number(e.amount)))}`}
                    valueColor={out ? colors.text : colors.ok}
                    valueSub={`${alli(e.balanceAfter)} after`}
                  />
                );
              })}
            </Card>
          </>
        ) : null}
        {transfers.length ? (
          <>
            <SectionHeader title="Member transfers" />
            <Card style={styles.list}>
              {transfers.map((t) => {
                const inbound = t.direction === 'in';
                return (
                  <ListRow
                    key={t.id}
                    icon={inbound ? 'arrowDownLeft' : 'arrowUpRight'}
                    title={`${inbound ? 'Received from' : 'Sent to'} ${transferCounterpart(t.counterpart)}`}
                    subtitle={`${t.note ? `${t.note} · ` : ''}${new Date(t.createdAt).toLocaleDateString()}`}
                    value={`${inbound ? '+' : '−'}${alli(t.amount)}`}
                    valueColor={inbound ? colors.ok : colors.text}
                    chevron={false}
                  />
                );
              })}
            </Card>
          </>
        ) : null}
      </View>

      <ConfirmSheet
        visible={memberSend !== null}
        eyebrow="Instant transfer"
        title={`Send to @${memberSend?.username ?? ''}`}
        lines={[
          { label: 'Amount', value: `${memberSend?.amount ?? ''} ALLI` },
          { label: 'Fee', value: '0 ALLI' },
        ]}
        total={{ label: 'Arrives now', value: `${memberSend?.amount ?? ''} ALLI` }}
        note="That address belongs to another member, so this is an instant internal transfer, not an on-chain withdrawal: no fee, no review, and it cannot be reversed."
        confirmLabel="Send now"
        onConfirm={() => void sendToMember()}
        onCancel={() => setMemberSend(null)}
      />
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
  source: { gap: 2 },
  qr: { alignItems: 'center', gap: spacing.lg },
  qrBox: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: '#FFFFFF' },
  list: { gap: spacing.lg },
  row: { gap: spacing.xs },
}));
