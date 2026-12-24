import { useState } from 'react';
import { View } from 'react-native';

import { Logo } from '@/components';
import { radius, themed } from '@/theme';

import { accessories, Particles, StringLights } from './Decor';
import { LogoAccessory } from './LogoAccessory';
import { Scene } from './Scene';
import { useSeason } from './useSeason';

const PICTURE = 150;

/** The ALLI mark at the top of the sign-in page, standing in the season's animated picture. Outside a theme: the mark. */
export function SeasonLogo({ size }: { size: number }) {
  const { theme } = useSeason();
  const [width, setWidth] = useState(0);
  if (!theme) return <Logo size={size} />;
  const { picture } = theme;
  return (
    <View style={styles.box} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Scene picture={picture} width={width} height={PICTURE} style={styles.under} />
      <Particles spec={picture.particles} width={width} height={PICTURE} active count={10} />
      <StringLights width={width} bulbs={picture.lights} />
      {/* In a view of its own: on the web, a bare svg would lie under the picture. */}
      <View>
        <Logo size={size} />
      </View>
      <LogoAccessory size={size} accessory={accessories[theme.accessory]} />
    </View>
  );
}

const styles = themed(() => ({
  box: { alignSelf: 'stretch', height: PICTURE, borderRadius: radius.lg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  under: { position: 'absolute', left: 0, top: 0 },
}));
