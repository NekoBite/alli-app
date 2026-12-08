import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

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
import {
  accountApi,
  TRANSFER_NOTE_MAX,
  transferAmountError,
  transferAmountLabel,
  transferCounterpart,
  transferRecipient,
  transferRecipientError,
  type Account,
  type AlliWithdrawalInfo,
  type MemberTransfer,
  type SentTransfer,
  type TransferCurrency,
} from '@/services/api';
import { colors, spacing, themed, useTheme } from '@/theme';
import { shortAddress } from '@/utils/format';

/** A fresh Idempotency-Key per attempt: the UUID the browser has, or a random fallback on Hermes. */
function newTransferKey(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `transfer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Wallet › Send to a member: move USDT from the balance, or ALLI held in the app, straight to another
 * member by @username or deposit address. Instant, no fee, no review — and final: nothing can bring a
 * transfer back. The back end refuses what it will not allow (the free tier only sends deposited
 * money, a paused switch, a minimum) and its message is shown exactly as it sent it.
 */
export default function TransferScreen() {
  useTheme();
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [alli, setAlli] = useState<AlliWithdrawalInfo | null>(null);
  const [failed, setFailed] = useState<string>();
  const [currency, setCurrency] = useState<TransferCurrency>('USDT');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<MemberTransfer[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [sent, setSent] = useState<SentTransfer | null>(null);
  // One key per attempt: a retried request after a failure happens once. A new attempt gets a new key.
  const pendingKey = useRef(newTransferKey());

  const load = useCallback(async () => {
    try {
      const [a, info] = await Promise.all([accountApi.get(), accountApi.alliWithdrawalInfo().catch(() => null)]);
      setAccount(a);
      setAlli(info);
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

  useEffect(() => {
    let live = true;
    accountApi.transfers(currency).then(
      (rows) => live && setHistory(rows),
      // The history is an extra: the form works without it.
      () => live && setHistory([]),
    );
    return () => {
      live = false;
    };
  }, [currency, sent]);

  const settings = account?.transfers;
  const enabled = settings?.enabled === true;
  const limits = currency === 'USDT' ? settings?.usdt : settings?.alli;
  const min = limits?.min ?? '0';
  const dailyLimit = limits?.dailyLimit ?? '0';
  // The free tier: only money the member put in may move before a membership. The server enforces it;
  // the ALLI screen already reports the same limit (`ownLimit`), so the amount field uses it too.
  const freeTier = currency === 'ALLI' ? !!alli && !alli.allowed : !!account && !account.membership.active;
  const available =
    currency === 'USDT'
      ? Number(account?.balance ?? 0)
      : Math.min(Number(alli?.balance ?? 0), alli?.ownLimit != null ? Number(alli.ownLimit) : Infinity);

  const recipient = transferRecipient(to);
  const recipientError = to.trim() ? transferRecipientError(to) : null;
  const amountError = transferAmountError(amount, { currency, min, balance: available });
  const alliReady = currency === 'USDT' || !!alli;
  const ready =
    enabled && alliReady && !!recipient && !recipientError && !!amount.trim() && !amountError && !busy;

  const recipientLabel = recipient
    ? recipient.kind === 'username'
      ? `@${recipient.username}`
      : shortAddress(recipient.address)
    : to.trim();

  const submit = async () => {
    setReview(false);
    setBusy(true);
    setError(null);
    try {
      const result = await accountApi.sendTransfer(
        {
          to: to.trim(),
          currency,
          amount: amount.trim(),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
        pendingKey.current,
      );
      // The attempt is over: anything after this is a new transfer, with a new key.
      pendingKey.current = newTransferKey();
      setSent(result);
      toast(result.duplicate ? 'This transfer was already sent' : 'Transfer sent', 'ok');
      void load();
    } catch (e) {
      // The back end's refusal (free tier, paused transfers, a limit) in its own words.
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const again = () => {
    setSent(null);
    setTo('');
    setAmount('');
    setNote('');
    setError(null);
  };

  if (!account && !failed) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Member transfer" title="Send to a member" back />
        <EmptyState title="Loading" body="Your member transfers." />
      </Screen>
    );
  }

  if (!account) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Member transfer" title="Send to a member" back />
        <EmptyState
          title="Could not load your transfers"
          body={failed ?? 'Try again in a moment.'}
          actionLabel="Try again"
          onAction={() => void load()}
        />
      </Screen>
    );
  }

  if (!enabled) {
    return (
      <Screen>
        <ScreenHeader eyebrow="Member transfer" title="Send to a member" back />
        <EmptyState
          icon="send"
          title="Transfers are not open yet"
          body="Sending money to another member is switched off at the moment. Your balance stays yours."
          actionLabel="Back to wallet"
          onAction={() => router.replace('/(tabs)/wallet')}
        />
      </Screen>
    );
  }

  if (sent) {
    const who = sent.toUsername ? `@${sent.toUsername}` : transferCounterpart(sent.counterpart);
    return (
      <Screen>
        <ScreenHeader eyebrow="Member transfer" title="Transfer sent" back />
        <View style={styles.stack}>
          <Card tone="hero" style={styles.success}>
            <Text variant="label" color={colors.textFaint}>
              Sent
            </Text>
            <Text variant="hero">{transferAmountLabel(sent.amount, sent.currency)}</Text>
            <Text variant="subtitle" center>
              to {who}
            </Text>
            {sent.duplicate ? (
              <Text variant="caption" color={colors.warn}>
                This is the transfer from your first attempt — it was not sent twice.
              </Text>
            ) : null}
            <Text variant="caption" color={colors.textDim} center>
              Instant and final. It cannot be reversed.
            </Text>
          </Card>
          <Button label="Back to wallet" onPress={() => router.replace('/(tabs)/wallet')} />
          <Button label="Send another transfer" variant="secondary" onPress={again} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader eyebrow="Member transfer" title="Send to a member" back />
      <View style={styles.stack}>
        <Segmented<TransferCurrency>
          options={[
            { value: 'USDT', label: 'USDT' },
            { value: 'ALLI', label: 'ALLI' },
          ]}
          value={currency}
          onChange={(c) => {
            setCurrency(c);
            setAmount('');
            setError(null);
          }}
        />

        <Card tone="hero" style={styles.hero}>
          <Text variant="label" color={colors.textFaint}>
            Available · {currency}
          </Text>
          <Text variant="title">{transferAmountLabel(available, currency)}</Text>
          <Text variant="caption" color={colors.textDim}>
            {currency === 'USDT' ? 'From your USDT balance' : 'ALLI held in the app'}
          </Text>
        </Card>

        {freeTier ? (
          <Card tone="warn">
            <Text variant="caption" color={colors.textDim}>
              No active membership: you can send only {currency} you deposited yourself until you buy or renew one. The server
              checks this and will tell you if a transfer is refused.
            </Text>
          </Card>
        ) : null}

        <Field
          label="To"
          icon="users"
          value={to}
          onChangeText={(t) => {
            setTo(t);
            setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="@username or 0x… deposit address"
          accessibilityLabel="Recipient username or deposit address"
          error={recipientError}
        />
        {recipient?.kind === 'address' ? (
          <Text variant="caption" color={colors.textDim}>
            A deposit address works too: the server looks the member up.
          </Text>
        ) : null}

        <Field
          label={`Amount (${currency})`}
          icon="coins"
          value={amount}
          onChangeText={(t) => {
            setAmount(t.replace(/[^\d.]/g, ''));
            setError(null);
          }}
          keyboardType="decimal-pad"
          placeholder={`At least ${transferAmountLabel(min, currency)}`}
          error={amountError}
          accessibilityLabel={`Amount in ${currency}`}
          right={
            <Button
              label="Max"
              variant="ghost"
              size="sm"
              onPress={() => setAmount(available > 0 ? String(available) : '')}
            />
          }
        />

        <Field
          label="Note (optional)"
          value={note}
          onChangeText={(t) => setNote(t.slice(0, TRANSFER_NOTE_MAX))}
          maxLength={TRANSFER_NOTE_MAX}
          placeholder="What is it for?"
          accessibilityLabel="Transfer note"
          right={
            <Text variant="caption" color={colors.textFaint}>
              {note.length}/{TRANSFER_NOTE_MAX}
            </Text>
          }
        />

        <KeyValueCard
          lines={[
            { label: 'Minimum', value: transferAmountLabel(min, currency) },
            { label: 'Daily limit', value: Number(dailyLimit) > 0 ? transferAmountLabel(dailyLimit, currency) : 'None' },
            { label: 'Fee', value: 'None' },
            { label: 'Arrives', value: 'Instantly' },
          ]}
          total={{
            label: 'You send',
            value: recipient && amount.trim() ? transferAmountLabel(amount.trim(), currency) : '—',
            color: colors.text,
          }}
        />

        <Card tone="warn" style={styles.notice}>
          <Text variant="caption" color={colors.textDim}>
            <Text variant="bodyStrong" color={colors.warn}>
              !{' '}
            </Text>
            Transfers are instant and final. Once sent they cannot be reversed or refunded — check the recipient
            before you send.
          </Text>
        </Card>

        {error ? (
          <Text variant="caption" color={colors.danger}>
            {error}
          </Text>
        ) : null}

        <Button
          label={`Send ${currency}`}
          hint={
            recipient && amount.trim()
              ? `${transferAmountLabel(amount.trim(), currency)} to ${recipientLabel}`
              : 'To a member, by @username or deposit address'
          }
          disabled={!ready}
          onPress={() => {
            setError(null);
            setReview(true);
          }}
        />

        <SectionHeader title="Your transfers" />
        {history.length === 0 ? (
          <Text variant="caption" color={colors.textDim}>
            Nothing yet. Money you send to a member, and money a member sends you, shows here.
          </Text>
        ) : (
          <Card style={styles.list}>
            {history.map((t) => {
              const inbound = t.direction === 'in';
              return (
                <ListRow
                  key={t.id}
                  icon={inbound ? 'arrowDownLeft' : 'arrowUpRight'}
                  title={`${inbound ? 'Received from' : 'Sent to'} ${transferCounterpart(t.counterpart)}`}
                  subtitle={`${t.note ? `${t.note} · ` : ''}${new Date(t.createdAt).toLocaleString()}`}
                  value={`${inbound ? '+' : '−'}${transferAmountLabel(t.amount, t.currency)}`}
                  valueColor={inbound ? colors.ok : colors.text}
                  chevron={false}
                />
              );
            })}
          </Card>
        )}
      </View>

      <ConfirmSheet
        visible={review}
        eyebrow="Member transfer"
        title={`Send ${transferAmountLabel(amount.trim(), currency)}`}
        lines={[
          { label: 'To', value: recipientLabel },
          { label: 'Currency', value: currency },
          ...(note.trim() ? [{ label: 'Note', value: note.trim() }] : []),
        ]}
        total={{ label: 'You send', value: transferAmountLabel(amount.trim(), currency) }}
        note="No fee. Instant and final — a transfer cannot be reversed."
        confirmLabel="Send transfer"
        busy={busy}
        onConfirm={() => void submit()}
        onCancel={() => setReview(false)}
      />
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  hero: { gap: spacing.xs },
  success: { gap: spacing.sm, alignItems: 'center', paddingVertical: spacing.xl },
  notice: { paddingVertical: spacing.sm },
  list: { gap: spacing.lg },
}));
