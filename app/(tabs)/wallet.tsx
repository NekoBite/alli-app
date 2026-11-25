import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Avatar,
  Card,
  EmptyState,
  Icon,
  type IconName,
  IconTile,
  InviteBanner,
  ListRow,
  Pill,
  Screen,
  ScreenHeader,
  SectionHeader,
  Text,
  toast,
  Button,
} from '@/components';
import { isAllirun } from '@/config/env';
import { BuyRunMembershipButton } from '@/features/account/BuyRunMembershipButton';
import { useAuthStore } from '@/features/auth/store';
import { useMarketStore } from '@/features/market/store';
import { initialsFor } from '@/features/profile/menu';
import { useWalletStore } from '@/features/wallet/store';
import { accountApi, runApi, type Account, type AlliWithdrawalInfo, type StarSwapInfo } from '@/services/api';
import { explorerTxUrl, tokenMeta, type TokenSymbol } from '@/services/chain';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';
import { formatFiat, formatMoney, formatStars, formatToken, shortAddress } from '@/utils/format';
import { relativeTime } from '@/utils/time';
import { showAlert } from '@/utils/alert';

const TOKENS: { symbol: TokenSymbol; glyph: string; label: (address?: string) => string }[] = [
  { symbol: 'ALLI', glyph: 'A', label: (a) => `BEP-20${a ? ` · ${shortAddress(a, 6, 4)}` : ''}` },
  { symbol: 'USDT', glyph: '$', label: () => 'BEP-20' },
  { symbol: 'BNB', glyph: 'B', label: () => 'Gas' },
];

type Activity = {
  id: string;
  title: string;
  sub: string;
  amount: string;
  positive: boolean;
  at: number;
  hash?: string;
};

/** 5.1 Wallet — self-custody balances, actions, backup reminder, and merged activity. */
export default function WalletScreen() {
  useTheme();
  const router = useRouter();
  const { account, transactions, load, loading, error, balanceOf, usdOf, prices } = useWalletStore();
  const orders = useMarketStore((s) => s.orders);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    void load();
  }, [load]);

  const total = prices
    ? TOKENS.reduce((sum, t) => sum + (usdOf(t.symbol) ?? 0), 0)
    : undefined;

  const activity = useMemo<Activity[]>(() => {
    const chainRows: Activity[] = transactions.map((tx) => ({
      id: tx.hash,
      title: tx.memo ?? (tx.direction === 'in' ? 'Received' : 'Sent'),
      sub: `${shortAddress(tx.counterparty)} · ${tx.status}`,
      amount: `${tx.direction === 'in' ? '+' : '−'}${formatToken(tx.amount)} ${tx.symbol}`,
      positive: tx.direction === 'in',
      at: tx.timestamp,
      hash: tx.hash,
    }));
    const orderRows: Activity[] = orders.map((o) => ({
      id: o.id,
      title: `Order #${o.number ?? o.id}`,
      sub: o.status === 'pending-payment' ? 'awaiting payment' : o.status,
      amount: `−${formatToken(o.total)} ${o.method}`,
      positive: false,
      at: o.createdAt,
      hash: o.txHash,
    }));
    return [...chainRows, ...orderRows].sort((a, b) => b.at - a.at);
  }, [transactions, orders]);

  const markBackedUp = useWalletStore((s) => s.markBackedUp);
  // The recovery flow depends on the custody model (README §1), which is not decided yet. Until
  // then this only records that the member has been shown the reminder and acted on it.
  const backup = () =>
    showAlert(
      'Back up your wallet',
      'Write your recovery phrase on paper and keep it offline. Anyone with it controls this wallet.',
      [
        { text: 'Later', style: 'cancel' },
        { text: 'I’ve written it down', onPress: markBackedUp },
      ],
    );

  const copy = async () => {
    if (!account) return;
    await Clipboard.setStringAsync(account.address);
    toast('Address copied', 'ok');
  };

  const actions: { icon: IconName; label: string; href?: Href; soon?: string }[] = [
    { icon: 'send', label: 'Send', href: '/wallet/send' },
    { icon: 'download', label: 'Receive', href: '/wallet/receive' },
    { icon: 'swap', label: 'Swap', soon: 'In-app ALLI ⇄ USDT swap is coming soon' },
    { icon: 'creditCard', label: 'Card', href: '/wallet/card' },
  ];

  return (
    <Screen inTabs onRefresh={load} refreshing={loading}>
      <ScreenHeader
        eyebrow="BNB Smart Chain"
        title="Wallet"
        right={<Avatar initials={initialsFor(user)} onPress={() => router.push('/account')} />}
      />

      <View style={styles.stack}>
        <InviteBanner
          title="ALLI Card referral"
          subtitle="Reserve your code · coming soon"
          href="/referrals/card"
        />

        {isAllirun ? (
          <LiveBalances />
        ) : (
          <Card style={styles.tight}>
            <ListRow icon="starFill" title="ALLI held in your ALLI APP balance" subtitle="From stars · send it to your wallet" value="Withdraw" onPress={() => router.push('/wallet/alli')} />
          </Card>
        )}

        {/* Member-to-member: USDT from the balance or ALLI held in the app, straight to another member. */}
        <Card style={styles.tight}>
          <ListRow
            icon="send"
            title="Send to a member"
            subtitle="Instant · by @username or deposit address · no fee"
            onPress={() => router.push('/wallet/transfer')}
          />
        </Card>

        {/* The self-custody token wallet. Not on the live site: it has no wallet whose keys the app holds. */}
        {isAllirun ? null : (
          <>
        <Card tone="hero" style={styles.total}>
          <Text variant="label" color={colors.textFaint}>
            Total balance
          </Text>
          <Text style={styles.big}>{total !== undefined ? formatFiat(total) : '—'}</Text>
          <View style={styles.rowBetween}>
            <Text variant="data" color={colors.textDim}>
              {account ? shortAddress(account.address, 6, 4) : 'No wallet yet'}
            </Text>
            {account ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Copy address" onPress={() => void copy()} hitSlop={8}>
                <Pill label="Copy" color={colors.textDim} />
              </Pressable>
            ) : null}
          </View>
        </Card>

        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable
              key={a.label}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              onPress={() => (a.href ? router.push(a.href) : toast(a.soon ?? ''))}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
            >
              <IconTile icon={a.icon} size={44} />
              <Text variant="bodyStrong" style={styles.actionLabel}>
                {a.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {account && !account.backedUp ? (
          <Card tone="warn" style={styles.notice} onPress={backup} accessibilityLabel="Back up your wallet">
            <Icon name="warning" size={20} color={colors.warn} />
            <Text variant="caption" color={colors.textDim} style={styles.flex}>
              Back up your wallet — write down your recovery phrase.
            </Text>
          </Card>
        ) : null}

        <Card style={styles.tight}>
          {TOKENS.map((t) => {
            const b = balanceOf(t.symbol);
            const usd = usdOf(t.symbol);
            return (
              <ListRow
                key={t.symbol}
                glyph={t.glyph}
                title={t.symbol}
                subtitle={t.label(tokenMeta(t.symbol).address)}
                value={b ? formatToken(b.formatted) : '—'}
                valueSub={usd !== undefined ? formatFiat(usd) : undefined}
              />
            );
          })}
        </Card>

        <View>
          <SectionHeader title="Activity" />
          {activity.length === 0 ? (
            <EmptyState icon="receipt" title="No activity yet" body="Transfers, star exchanges, orders and credit purchases show up here." />
          ) : (
            <Card style={styles.tight}>
              {activity.slice(0, 20).map((row) => (
                <ListRow
                  key={row.id}
                  title={row.title}
                  subtitle={`${row.sub} · ${relativeTime(row.at)}`}
                  value={row.amount}
                  valueColor={row.positive ? colors.ok : colors.text}
                  chevron={false}
                  onPress={row.hash ? () => void Linking.openURL(explorerTxUrl(row.hash!)) : undefined}
                />
              ))}
            </Card>
          )}
        </View>

          </>
        )}

        {error && !isAllirun ? (
          <Text variant="caption" color={colors.danger}>
            {error}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

/**
 * The live site: the USDT balance the ALLI APP back end holds for the member (deposits, membership,
 * commission, withdrawals), and their deposit address. The token side of the wallet is not live yet
 * and sits under the cover below.
 *
 * "Your wallet" shows the member's deposit address, where USDT and ALLI are credited. It used to show
 * the self-custody wallet made at sign-up, whose keys only the member held: members sent tokens there,
 * nothing was credited, and without their recovery phrase no one could move them.
 */
function LiveBalances() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState<string>();
  const [swap, setSwap] = useState<StarSwapInfo | null>(null);
  const [alli, setAlli] = useState<AlliWithdrawalInfo | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      accountApi
        .get()
        .then((a) => live && (setAccount(a), setFailed(undefined)))
        .catch((e: Error) => live && setFailed(e.message));
      runApi
        .getStarSwap?.()
        .then((s) => live && setSwap(s))
        .catch(() => undefined);
      // The ALLI held in your ALLI APP balance: from stars and deposited, one balance.
      accountApi
        .alliWithdrawalInfo()
        .then((a) => live && setAlli(a))
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }, []),
  );
  const depositAddress = account?.depositAddress ?? null;
  return (
    <>
      <Card tone="hero" style={styles.total} onPress={() => router.push('/account/balance')} accessibilityLabel="Open your USDT balance">
        <Text variant="label" color={colors.textFaint}>
          USDT balance · BEP-20
        </Text>
        <Text style={styles.big}>{account ? `${formatMoney(Number(account.balance))} USDT` : '—'}</Text>
        <Text variant="caption" color={colors.textDim}>
          {account?.membership.active
            ? `Member · ${account.runCredits} run cycles left`
            : 'Deposit USDT to buy a membership'}
        </Text>
        <View style={styles.pairButtons}>
          <Button label="Deposit" size="sm" onPress={() => router.push('/account/balance?tab=deposit')} style={styles.flex} />
          <Button label="Withdraw" size="sm" variant="secondary" onPress={() => router.push('/account/balance?tab=withdraw')} style={styles.flex} />
        </View>
        {/* The main thing the app sells: one large button straight to the Buy tab. */}
        <BuyRunMembershipButton account={account} onPress={() => router.push('/account/balance?tab=buy')} style={styles.buyMembership} />
        {failed ? (
          <Text variant="caption" color={colors.danger}>
            {failed}
          </Text>
        ) : null}
      </Card>
      {alli || swap ? (
        <Card style={styles.alliCard}>
          <ListRow
            icon="starFill"
            title={`${formatToken(alli ? Number(alli.balance) : (swap?.alliBalance ?? 0))} ALLI`}
            subtitle={
              alli
                ? `${formatToken(Number(alli.fromStars))} from stars · ${formatToken(Number(alli.deposited))} deposited`
                : `From stars · ${formatStars(swap?.stars ?? 0)} ★ to swap`
            }
            onPress={() => router.push('/wallet/alli')}
          />
          <View style={styles.pairButtons}>
            <Button label="Deposit ALLI" size="sm" variant="secondary" onPress={() => router.push('/wallet/alli?tab=deposit')} style={styles.flex} />
            <Button label="Withdraw" size="sm" variant="secondary" onPress={() => router.push('/wallet/alli')} style={styles.flex} />
          </View>
        </Card>
      ) : null}
      {depositAddress ? (
        <Card style={styles.tight}>
          <ListRow
            icon="wallet"
            title="Your wallet"
            subtitle={shortAddress(depositAddress, 6, 4)}
            value="Copy"
            chevron={false}
            onPress={() => void Clipboard.setStringAsync(depositAddress).then(() => toast('Deposit address copied', 'ok'))}
          />
        </Card>
      ) : null}
    </>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  pairButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  buyMembership: { marginTop: spacing.sm },
  stack: { gap: 14 },
  total: { gap: spacing.sm },
  big: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 48, color: colors.text, letterSpacing: -0.8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionLabel: { fontSize: 13 },
  pressed: { opacity: 0.8 },
  notice: { flexDirection: 'row', gap: spacing.md },
  tight: { paddingVertical: 6 },
  alliCard: { paddingTop: 6, gap: spacing.xs },
}));
