import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { colors, fonts, radius, spacing, themed } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
  /** The number is a box that can be typed in, between the two buttons. For amounts too large to tap to. */
  typed?: boolean;
};

/** The − n + quantity control (cart lines, product quantity). */
export function Stepper({ value, onChange, min = 0, max = 99, label = 'Quantity', typed = false }: Props) {
  // What is in the box while it is not yet a number that can be used. Entering the box empties it, with the value behind it as a
  // hint, so typing 3 over 1 is 3 and never 13; leaving it shows the value again.
  const [draft, setDraft] = useState<string | null>(null);
  const step = (to: number) => {
    setDraft(null);
    onChange(to);
  };
  const type = (text: string) => {
    const digits = text.replace(/\D/g, '');
    const n = Number(digits);
    if (!digits || n < min) return setDraft(digits);
    step(Math.min(n, max));
  };
  return (
    <View style={styles.root} accessibilityLabel={typed ? undefined : `${label} ${value}`}>
      <Step icon="minus" label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onPress={() => step(value - 1)} />
      {typed ? (
        <TextInput
          accessibilityLabel={label}
          value={draft ?? String(value)}
          onChangeText={type}
          onFocus={() => setDraft('')}
          onBlur={() => setDraft(null)}
          placeholder={String(value)}
          placeholderTextColor={colors.placeholder}
          keyboardType="number-pad"
          inputMode="numeric"
          selectionColor={colors.accent}
          style={styles.box}
        />
      ) : (
        <Text variant="dataStrong" style={styles.value}>
          {value}
        </Text>
      )}
      <Step icon="plus" label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onPress={() => step(value + 1)} />
    </View>
  );
}

function Step({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.btn, disabled && { opacity: 0.35 }]}
    >
      <Icon name={icon} size={16} color={colors.accent} />
    </Pressable>
  );
}

const styles = themed(() => ({
  root: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  btn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { minWidth: 18, textAlign: 'center' },
  box: {
    width: 88,
    height: 44,
    paddingVertical: 0,
    paddingHorizontal: spacing.sm,
    textAlign: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface2,
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: 16,
  },
}));
