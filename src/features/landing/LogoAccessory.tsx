import { StyleSheet, View } from 'react-native';

import { type Accessory } from './Decor';
import { hidden } from './Scene';

/** What the logo wears, placed over a logo of `size` px in the middle of the same box. */
export function LogoAccessory({ size, accessory }: { size: number; accessory?: Accessory }) {
  if (!accessory) return null;
  const { at } = accessory;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.middle]} {...hidden}>
      <View
        style={[
          styles.middle,
          {
            width: size,
            height: size,
            // Centred on: the top-right corner, the top edge's middle, or the bottom edge's middle.
            marginLeft: at === 'corner' ? size * 0.84 : 0,
            marginTop: at === 'corner' ? -size * 1.04 : at === 'top' ? -size * 1.4 : size * 1.04,
          },
        ]}
      >
        {accessory.draw(size)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ middle: { alignItems: 'center', justifyContent: 'center' } });
