import { Pressable, View } from 'react-native';

import { colors, fonts } from '@/theme';
import { Text } from './Text';

type Props = {
  initials: string;
  size?: number;
  onPress?: () => void;
};

/** The account button: initials on a green disc. Opens the Account page. */
export function Avatar({ initials, size = 40, onPress }: Props) {
  const disc = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.36, lineHeight: size * 0.5 }} color={colors.onPrimary}>
        {initials}
      </Text>
    </View>
  );
  if (!onPress) return disc;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={onPress} hitSlop={6}>
      {disc}
    </Pressable>
  );
}
