import { useId } from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type Props = {
  size?: number;
  /** A white tile behind the same orange A, for a place where the green tile would vanish into a green background. */
  inverse?: boolean;
};

/**
 * The ALLI mark, the same as the site's favicon (`/logo.svg` on the server): an orange-gradient "A" on a green rounded
 * square. Fixed colours, as in the favicon, so it looks the same in both themes and on every screen.
 */
export function Logo({ size = 56, inverse }: Props) {
  // Its own id for each mark: in a browser, one that shares its gradient with a mark on a hidden screen loses its A.
  const orange = `alli-orange-${useId().replace(/\W/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="ALLI">
      <Defs>
        <LinearGradient id={orange} x1="10" y1="52.5" x2="54" y2="9" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#E24522" />
          <Stop offset="1" stopColor="#FF6A3D" />
        </LinearGradient>
      </Defs>
      <Rect width={64} height={64} rx={14} fill={inverse ? '#FFFFFF' : '#22C55E'} />
      <Path fill={`url(#${orange})`} d="M32 9 54 52.5H42.5L32 25 21.5 52.5H10L32 9Z" />
      <Path fill={`url(#${orange})`} d="M32 33.5 38.4 52.5H25.6Z" />
    </Svg>
  );
}
