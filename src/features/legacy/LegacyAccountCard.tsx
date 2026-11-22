import { View } from 'react-native';

import { Card, Text } from '@/components';
import type { LegacyAccount } from '@/services/api/legacy';
import { colors, spacing, themed, useTheme } from '@/theme';
import { formatAmount, tierName } from './labels';

/** What an old AURA RUN account held, as the old site's admin panel showed it. Balances are a record: they do not move. */
export function LegacyAccountCard({ account, title }: { account: LegacyAccount; title?: string }) {
  useTheme();
  const rows: [string, string][] = [
    ['Old ALLI balance (does not move)', formatAmount(account.alli)],
    ['Old USDT balance (does not move)', formatAmount(account.usdt, 6)],
    ['Shoe', tierName(account.tier)],
    ['Direct referrals', account.directReferrals === null ? 'Not known yet' : String(account.directReferrals)],
  ];
  if (account.registeredAt) rows.push(['Joined AURA RUN', account.registeredAt.slice(0, 10)]);
  return (
    <Card tone="accent" style={styles.card}>
      {title ? <Text variant="bodyStrong">{title}</Text> : null}
      <Text variant="address" color={colors.textDim} numberOfLines={1}>
        {account.email}
      </Text>
      <View style={styles.rows}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text variant="body" color={colors.textDim}>
              {label}
            </Text>
            <Text variant="bodyStrong">{value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = themed(() => ({
  card: { gap: spacing.sm },
  rows: { gap: spacing.xs, marginTop: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
}));
