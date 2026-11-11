import { View, type ViewStyle } from 'react-native';

import { Icon, Text } from '@/components';
import { colors, radius, themed } from '@/theme';

/**
 * Placeholder for product photography: a soft block with the kit's image icon. `label` is only
 * drawn when it says something ("SOLD OUT"). Swap for an <Image> once listings carry photos.
 */
export function ProductImage({ label = 'IMG', style }: { label?: string; style?: ViewStyle }) {
  return (
    <View style={[styles.root, style]}>
      <Icon name="image" size={28} color={colors.placeholder} />
      {label !== 'IMG' ? (
        <Text variant="label" color={colors.textFaint}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  root: { alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: radius.md, backgroundColor: colors.surface2 },
}));
