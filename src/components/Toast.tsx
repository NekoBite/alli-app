import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { colors, radius, spacing, themed } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

type ToastState = {
  message: string | null;
  tone: 'default' | 'ok' | 'error';
  show: (message: string, tone?: ToastState['tone']) => void;
  clear: () => void;
};

const useToastStore = create<ToastState>((set) => ({
  message: null,
  tone: 'default',
  show: (message, tone = 'default') => set({ message, tone }),
  clear: () => set({ message: null }),
}));

/** Show a short confirmation ("Address copied", "Added to cart"). */
export const toast = (message: string, tone?: ToastState['tone']) =>
  useToastStore.getState().show(message, tone);

/** Mounted once in the root layout. */
export function ToastHost() {
  const { message, tone, clear } = useToastStore();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(clear, 2200);
    return () => clearTimeout(t);
  }, [message, clear]);

  if (!message) return null;
  const tint = tone === 'error' ? colors.danger : tone === 'ok' ? colors.ok : colors.accent;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.sm }]}>
      <View accessibilityLiveRegion="polite" style={styles.toast}>
        <Icon name={tone === 'error' ? 'dangerCircle' : 'checkCircle'} size={20} color={tint} />
        <Text variant="captionStrong" style={styles.text}>
          {message}
        </Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { position: 'absolute', left: spacing.gutter, right: spacing.gutter, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.modal,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  text: { flexShrink: 1 },
}));
