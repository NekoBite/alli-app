import { View } from 'react-native';

import { Logo } from '@/components/Logo';

import { accessories } from './Decor';
import { LogoAccessory } from './LogoAccessory';
import { useSeason } from './useSeason';

/** The ALLI mark at the top of the tabs, wearing the season's hat. */
export function SeasonMark({ size }: { size: number }) {
  const { theme } = useSeason();
  return (
    <View style={{ width: size, height: size }}>
      <Logo size={size} />
      <LogoAccessory size={size} accessory={theme ? accessories[theme.accessory] : undefined} />
    </View>
  );
}
