import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, radius, spacing, themed } from '@/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = TextInputProps & {
  label?: string;
  /** The kit's leading icon (an envelope for email, a lock for a password). */
  icon?: IconName;
  /** Right-hand slot inside the field (Scan, Max). */
  right?: React.ReactNode;
  error?: string | null;
  /** Wallet addresses and hashes: set in the monospace face. */
  mono?: boolean;
};

/**
 * The kit's input: a bold label over a 12 pt-cornered field that turns green, with a soft green
 * fill, while it has focus. A password field (`secureTextEntry`) gets its own Show / Hide button,
 * so every password box can be checked before it is sent.
 */
export function Field({ label, icon, right, error, mono, style, onFocus, onBlur, secureTextEntry, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const toggle = secureTextEntry ? (
    <Button
      label={reveal ? 'Hide' : 'Show'}
      variant="ghost"
      size="sm"
      accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
      onPress={() => setReveal((v) => !v)}
    />
  ) : null;
  return (
    <View style={styles.root}>
      {label ? <Text variant="captionStrong">{label}</Text> : null}
      <View style={[styles.box, focused && styles.focused, !!error && styles.error]}>
        {icon ? <Icon name={icon} size={20} color={focused ? colors.accent : colors.placeholder} /> : null}
        <TextInput
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.accent}
          {...rest}
          secureTextEntry={!!secureTextEntry && !reveal}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, mono && styles.mono, style]}
        />
        {right}
        {toggle}
      </View>
      {error ? (
        <Text variant="caption" color={colors.danger}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  root: { gap: spacing.sm },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 58,
    paddingHorizontal: 20,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  focused: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  error: { borderColor: colors.danger },
  input: {
    flex: 1,
    // The field draws its own green focus state; the browser's focus ring would sit inside it.
    outlineWidth: 0,
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: 16,
    paddingVertical: 14,
  },
  mono: { fontFamily: fonts.address, fontSize: 13 },
}));
