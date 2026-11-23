import { View, type ViewStyle } from 'react-native';

import { Button } from '@/components';
import type { Account } from '@/services/api';
import { colors, palette, radius, themed } from '@/theme';
import { formatMoney } from '@/utils/format';

type Props = {
  /** The member's account, for the label (buy or renew) and the price line. Without it the button shows no price. */
  account?: Account | null;
  onPress: () => void;
  /** Overrides the price line (the Buy tab shows the price alone). */
  hint?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

/**
 * The one action the app exists for: buying (or renewing) the Run membership. The extra-large brand pill inside a
 * white ring with a gap, and a soft green glow, so it stands apart from every other button. Used on Today, on the
 * Wallet and on the USDT balance's Buy tab.
 */
export function BuyRunMembershipButton({ account, onPress, hint, loading, disabled, style }: Props) {
  const active = !!account?.membership.active;
  const price = account ? `${formatMoney(Number(account.membershipPrice))} USDT · ${account.membershipDays} days` : undefined;
  return (
    <View style={[styles.ring, disabled && styles.ringDisabled, style]}>
      <Button
        label={active ? 'Renew Run Membership' : 'Buy Run Membership'}
        hint={hint ?? price}
        size="xl"
        loading={loading}
        disabled={disabled}
        onPress={onPress}
      />
    </View>
  );
}

const styles = themed(() => ({
  ring: {
    padding: 4,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: palette.white,
    // A green glow outside the ring: it also marks the ring on the light theme's white cards.
    shadowColor: colors.primary,
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  ringDisabled: { opacity: 0.6 },
}));
