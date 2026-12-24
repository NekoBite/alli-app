import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import {
  Button,
  Card,
  ConfirmSheet,
  EmptyState,
  Field,
  KeyValueCard,
  ListRow,
  Screen,
  ScreenHeader,
  SectionHeader,
  Segmented,
  Text,
  toast,
} from '@/components';
import { BuyRunMembershipButton } from '@/features/account/BuyRunMembershipButton';
import { accountApi, addressTarget, transferCounterpart, type Account, type MemberTransfer, type UsdtTransaction, type Withdrawal } from '@/services/api';
import { colors, radius, spacing, themed, useTheme } from '@/theme';
import { formatMoney } from '@/utils/format';

type Tab = 'deposit' | 'buy' | 'withdraw';

const KIND_LABEL: Record<UsdtTransaction['kind'], string> = {
  deposit: 'Deposit',
  membership_purchase: 'Membership',
  extra_runs_purchase: 'Extra runs',
  commission: 'Commission',
  withdrawal: 'Withdrawal',
  withdrawal_reversal: 'Withdrawal refunded',
  adjustment: 'Adjustment',
  legacy_import: 'From your AURA RUN account',
  transfer_in: 'Transfer received',
  transfer_out: 'Transfer sent',
  garden_plant: 'Garden trees bought',
  garden_reward: 'Garden reward',
  garden_commission: 'Garden commission',
  garden_unstake: 'Garden trees taken out',
  garden_buyback: 'Garden trees bought back',
};

const STATUS_LABEL: Record<Withdrawal['status'], string> = {
  pending_review: 'Waiting for review',
  approved: 'Approved, sending soon',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Failed, refunded',
  rejected: 'Not approved, refunded',
  cancelled: 'Cancelled',
};

const usdt = (s: string) => `${formatMoney(Number(s))} USDT`;
const key = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Account › USDT balance: the member's custodial balance on ALLI. Deposit BEP-20 USDT to a personal
 * address, buy a membership or extra runs from the balance (commission goes to your sponsors at once),
 * and withdraw to your own wallet after an admin reviews it.
 */
export default function BalanceScreen() {
  useTheme();
  const [account, setAccount] = useState<Account | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [txs, setTxs] = useState<UsdtTransaction[]>([]);
  const [transfers, setTransfers] = useState<MemberTransfer[]>([]);
  // The wallet's buttons open this screen on the tab they name (`?tab=buy`).
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(
    params.tab === 'buy' || params.tab === 'withdraw' ? params.tab : 'deposit',
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Member-to-member transfers are their own ledger (`GET /api/me/transfers`): an extra, like the
  // ALLI history on the ALLI screen, so the balance page works where the back end has none.
  const loadTransfers = useCallback(() => accountApi.transfers('USDT').then(setTransfers, () => undefined), []);

  const load = useCallback(
    () =>
      Promise.all([accountApi.get(), accountApi.withdrawals(), accountApi.transactions()])
        .then(
          ([a, w, t]) => {
            setAccount(a);
            setWithdrawals(w);
            setTxs(t);
            setError(null);
          },
          (e: Error) => setError(e.message),
        )
        .then(loadTransfers),
    [loadTransfers],
  );

  useEffect(() => {
    let live = true;
    Promise.all([accountApi.get(), accountApi.withdrawals(), accountApi.transactions()]).then(
      ([a, w, t]) => {
        if (!live) return;
        setAccount(a);
        setWithdrawals(w);
        setTxs(t);
      },
      (e: Error) => live && setError(e.message),
    );
    accountApi.transfers('USDT').then(
      (rows) => live && setTransfers(rows),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (!account) {
    return (
      <Screen>
        <ScreenHeader title="USDT balance" back />
        {error ? <EmptyState title="Could not load your balance" body={error} actionLabel="Try again" onAction={() => void load()} /> : null}
      </Screen>
    );
  }

  return (
    <Screen onRefresh={() => void refresh()} refreshing={refreshing}>
      <ScreenHeader eyebrow="BNB Smart Chain · BEP-20" title="USDT balance" back />
      <View style={styles.stack}>
        <Card style={styles.hero}>
          <Text variant="caption" color={colors.textDim}>
            Available
          </Text>
          <Text variant="hero">{formatMoney(Number(account.balance))}</Text>
          <Text variant="captionStrong" color={colors.textDim}>
            USDT · {account.runCredits} run credits ·{' '}
            {account.membership.active && account.membership.expiresAt
              ? `member until ${new Date(account.membership.expiresAt).toLocaleDateString()}`
              : 'no active membership'}
          </Text>
        </Card>

        <Segmented<Tab>
          options={[
            { value: 'deposit', label: 'Deposit' },
            { value: 'buy', label: 'Buy' },
            { value: 'withdraw', label: 'Withdraw' },
          ]}
          value={tab}
          onChange={setTab}
        />

        {tab === 'deposit' ? <Deposit account={account} /> : null}
        {tab === 'buy' ? <Buy account={account} onDone={load} /> : null}
        {tab === 'withdraw' ? <Withdraw account={account} withdrawals={withdrawals} onDone={load} /> : null}

        <SectionHeader title="Activity" />
        {txs.length === 0 ? (
          <Text variant="caption" color={colors.textDim}>
            Nothing yet. Deposits, purchases, commissions and withdrawals show here.
          </Text>
        ) : (
          <Card style={styles.list}>
            {txs.map((t) => (
              <ListRow
                key={t.id}
                icon={Number(t.amount) >= 0 ? 'arrowDownLeft' : 'arrowUpRight'}
                title={KIND_LABEL[t.kind]}
                subtitle={
                  t.kind === 'commission' && t.generation
                    ? `Gen ${t.generation}${t.fromUsername ? ` · from ${t.fromUsername}` : ''}`
                    : new Date(t.createdAt).toLocaleString()
                }
                value={`${Number(t.amount) >= 0 ? '+' : ''}${formatMoney(Number(t.amount))}`}
                valueColor={Number(t.amount) >= 0 ? colors.ok : colors.text}
              />
            ))}
          </Card>
        )}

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
                    subtitle={`${t.note ? `${t.note} · ` : ''}${new Date(t.createdAt).toLocaleString()}`}
                    value={`${inbound ? '+' : '−'}${formatMoney(Number(t.amount))} USDT`}
                    valueColor={inbound ? colors.ok : colors.text}
                    chevron={false}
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

function Deposit({ account }: { account: Account }) {
  if (!account.depositAddress) {
    return <EmptyState title="Deposits are not open yet" body="Your deposit address appears here once deposits are switched on." />;
  }
  const address = account.depositAddress;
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
      <Text variant="caption" color={colors.textDim}>
        Send only USDT on BNB Smart Chain (BEP-20) to this address. It is yours alone and is credited once the transfer has
        enough confirmations, usually within a few minutes. ALLI (BEP-20) sent here goes to your ALLI balance (Wallet ›
        ALLI). Other tokens or networks are lost.
      </Text>
    </View>
  );
}

/** The most extra run credits one purchase can be for (the ALLI APP back end's limit). */
const MAX_RUNS_PER_ORDER = 10000;

function Buy({ account, onDone }: { account: Account; onDone: () => Promise<void> }) {
  // Typed, not stepped: digits only, at most five of them.
  const [runsText, setRunsText] = useState('10');
  const [busy, setBusy] = useState<'membership' | 'runs' | null>(null);
  const [confirm, setConfirm] = useState<'membership' | 'runs' | null>(null);
  // One key per confirmation: a double tap or a retried request buys once.
  const pendingKey = useRef(key());
  // maxPerMonth 0 means no monthly cap; the server still takes at most MAX_RUNS_PER_ORDER in one purchase.
  const capped = account.extraRuns.maxPerMonth > 0;
  const left = capped
    ? Math.max(0, Math.min(MAX_RUNS_PER_ORDER, account.extraRuns.maxPerMonth - account.extraRuns.boughtThisMonth))
    : MAX_RUNS_PER_ORDER;
  const runs = runsText === '' ? 0 : Number(runsText);
  const runsValid = runs >= 1 && runs <= left;
  const runsError =
    runsText === '' || runsValid
      ? null
      : runs < 1
        ? 'Enter at least 1 run credit.'
        : capped
          ? `You can buy up to ${left} more this month.`
          : `You can buy up to ${left} in one go.`;
  const runsCost = (Number(account.extraRuns.price) * (runsValid ? runs : 0)).toFixed(6);

  const buy = async (what: 'membership' | 'runs') => {
    setConfirm(null);
    setBusy(what);
    try {
      const r = what === 'membership'
        ? await accountApi.buyMembership(pendingKey.current)
        : await accountApi.buyExtraRuns(runs, pendingKey.current);
      toast(r.duplicate ? 'Already bought' : what === 'membership' ? 'Membership renewed' : `${runs} run credit${runs === 1 ? '' : 's'} added`);
      pendingKey.current = key();
      await onDone();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.stack}>
      <KeyValueCard
        title="Membership"
        lines={[
          { label: 'Price', value: usdt(account.membershipPrice) },
          { label: 'Adds', value: `${account.membershipDays} days · ${account.runCyclesPerMembership} run credits` },
          { label: 'Status', value: account.membership.active ? 'Active — a renewal stacks on top' : 'Not active' },
        ]}
      />
      <BuyRunMembershipButton
        account={account}
        hint={usdt(account.membershipPrice)}
        loading={busy === 'membership'}
        disabled={busy !== null}
        onPress={() => setConfirm('membership')}
      />

      <SectionHeader
        title="Extra runs"
        note={!account.extraRuns.onSale ? 'Not on sale' : capped ? `${left} left this month` : 'No monthly limit'}
      />
      {account.extraRuns.onSale ? (
        <>
          <Field
            label="Run credits to buy"
            icon="run"
            value={runsText}
            onChangeText={(t) => setRunsText(t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 5))}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder={left > 0 ? `1 to ${left}` : 'None left this month'}
            maxLength={5}
            error={runsError}
            editable={left > 0}
            accessibilityLabel="Number of run credits to buy"
            right={capped && left > 0 ? <Button label="Max" variant="ghost" size="sm" onPress={() => setRunsText(String(left))} /> : null}
          />
          <Button
            label={runsValid ? `Buy ${runs} run credit${runs === 1 ? '' : 's'}` : 'Buy run credits'}
            hint={runsValid ? `${formatMoney(Number(runsCost))} USDT · ${account.extraRuns.price} each` : `${account.extraRuns.price} USDT each`}
            variant="secondary"
            loading={busy === 'runs'}
            disabled={busy !== null || !account.membership.active || !runsValid}
            onPress={() => setConfirm('runs')}
          />
          {!account.membership.active ? (
            <Text variant="caption" color={colors.textDim}>
              Extra runs are added on top of an active membership.
            </Text>
          ) : null}
        </>
      ) : null}

      <ConfirmSheet
        visible={confirm !== null}
        eyebrow="From your USDT balance"
        title={confirm === 'membership' ? 'Buy Run Membership' : `Buy ${runs} run credit${runs === 1 ? '' : 's'}`}
        lines={
          confirm === 'membership'
            ? [{ label: 'Adds', value: `${account.membershipDays} days · ${account.runCyclesPerMembership} run credits` }]
            : [{ label: 'Price each', value: usdt(account.extraRuns.price) }]
        }
        total={{
          label: 'You pay',
          value: confirm === 'membership' ? usdt(account.membershipPrice) : `${formatMoney(Number(runsCost))} USDT`,
        }}
        note="Commission is paid to your sponsors from this purchase."
        confirmLabel="Buy"
        onConfirm={() => {
          if (confirm) void buy(confirm);
        }}
        onCancel={() => setConfirm(null)}
      />
    </View>
  );
}

function Withdraw({ account, withdrawals, onDone }: { account: Account; withdrawals: Withdrawal[]; onDone: () => Promise<void> }) {
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The address turned out to be another member's deposit address: confirm sending it instantly instead.
  const [memberSend, setMemberSend] = useState<{ username: string; address: string; amount: string } | null>(null);
  const pendingKey = useRef(key());
  const w = account.withdrawals;
  const n = Number(amount);
  // The server checks the minimum: a transfer to a member has its own (usually smaller) one, so the
  // button cannot decide it from the withdrawal rules alone.
  const valid = /^0x[0-9a-fA-F]{40}$/.test(address.trim()) && Number.isFinite(n) && n > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const to = address.trim();
    const value = amount.trim();
    try {
      // Another member's deposit address is not an external wallet: offer the instant transfer instead of
      // letting the withdrawal be refused (the back end refuses in-platform addresses by design).
      if (account.transfers?.enabled) {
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
      // Not a member's address: only the withdrawal path is left, and that one is switched off.
      if (!w.enabled) {
        setError('Withdrawals are paused at the moment. Please try again later.');
        return;
      }
      await accountApi.requestWithdrawal(to, value, pendingKey.current);
      pendingKey.current = key();
      setAmount('');
      toast('Withdrawal requested. It is reviewed before it is sent.');
      await onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** Confirmed: pay a member instantly as an internal transfer (no fee, no review). */
  const sendToMember = async () => {
    const plan = memberSend;
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      await accountApi.sendTransfer({ to: plan.address, currency: 'USDT', amount: plan.amount }, pendingKey.current);
      pendingKey.current = key();
      setMemberSend(null);
      setAmount('');
      toast(`Sent ${plan.amount} USDT to @${plan.username}`, 'ok');
      await onDone();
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
      toast('Withdrawal cancelled and refunded');
      await onDone();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <View style={styles.stack}>
      {!w.enabled ? (
        <Text variant="body" color={colors.warn}>
          Withdrawals are paused at the moment. Sending to another member’s deposit address still works — it is an
          instant transfer, not a withdrawal.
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
        label="Amount (USDT)"
        icon="dollar"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder={`At least ${w.min}`}
        error={error}
        right={<Button label="Max" variant="ghost" size="sm" onPress={() => setAmount(account.balance)} />}
      />
      <KeyValueCard
        lines={[
          { label: 'Minimum', value: usdt(w.min) },
          { label: 'Fee', value: usdt(w.fee) },
          { label: 'Daily limit', value: Number(w.dailyLimit) > 0 ? usdt(w.dailyLimit) : 'None' },
        ]}
        total={{ label: 'You receive', value: valid ? usdt(String(n - Number(w.fee))) : '—' }}
      />
      <Button label="Request withdrawal" loading={busy} disabled={!valid || busy} onPress={() => void submit()} />
      <Text variant="caption" color={colors.textDim}>
        The amount leaves your balance when you ask. An admin reviews each request, then it is sent on chain. You can
        cancel while it waits for review; a rejected or failed withdrawal is refunded in full.
      </Text>

      {withdrawals.length ? (
        <>
          <SectionHeader title="Your withdrawals" />
          <Card style={styles.list}>
            {withdrawals.map((x) => (
              <View key={x.id} style={styles.withdrawal}>
                <ListRow
                  icon="upload"
                  title={`${formatMoney(Number(x.netAmount))} USDT`}
                  subtitle={`${STATUS_LABEL[x.status]} · ${new Date(x.createdAt).toLocaleDateString()}`}
                  value={`${x.toAddress.slice(0, 6)}…${x.toAddress.slice(-4)}`}
                />
                {x.reason ? (
                  <Text variant="caption" color={colors.danger}>
                    {x.reason}
                  </Text>
                ) : null}
                {x.status === 'pending_review' ? (
                  <Button label="Cancel" variant="ghost" size="sm" onPress={() => void cancel(x.id)} />
                ) : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <ConfirmSheet
        visible={memberSend !== null}
        eyebrow="Instant transfer"
        title={`Send to @${memberSend?.username ?? ''}`}
        lines={[
          { label: 'Amount', value: `${memberSend?.amount ?? ''} USDT` },
          { label: 'Fee', value: '0.00 USDT' },
        ]}
        total={{ label: 'Arrives now', value: `${memberSend?.amount ?? ''} USDT` }}
        note="That address belongs to another member, so this is an instant internal transfer, not an on-chain withdrawal: no fee, no review, and it cannot be reversed."
        confirmLabel="Send now"
        onConfirm={() => void sendToMember()}
        onCancel={() => setMemberSend(null)}
      />
    </View>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  hero: { gap: spacing.xs, alignItems: 'center', paddingVertical: spacing.xl },
  qr: { alignItems: 'center', gap: spacing.lg },
  qrBox: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: '#FFFFFF' },
  list: { gap: spacing.lg },
  withdrawal: { gap: spacing.xs },
}));
