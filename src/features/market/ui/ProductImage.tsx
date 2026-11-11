import { LinearGradient } from 'expo-linear-gradient';
import { type ViewStyle } from 'react-native';

import { Text } from '@/components';
import { colors, radius, themed } from '@/theme';

/**
 * Placeholder for product photography: the wireframes' warm red block with a mono caption.
 * Swap for an <Image> once listings carry photos.
 */
export function ProductImage({ label = 'IMG', style }: { label?: string; style?: ViewStyle }) {
  return (
    <LinearGradient
      colors={['#6A2412', '#3A120A']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.root, style]}
    >
      <Text variant="label" color={colors.textFaint}>
        {label}
      </Text>
    </LinearGradient>
  );
}

const styles = themed(() => ({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
}));
