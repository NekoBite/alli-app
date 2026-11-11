import Svg, { ClipPath, Defs, Path } from 'react-native-svg';

import { iconData, type IconName, type IconShape } from '@/assets/icons.generated';
import { colors } from '@/theme';

export type { IconName };

type Props = {
  name: IconName;
  size?: number;
  color?: string;
};

/**
 * One of the TrackFit kit's icons (Iconly, plus the kit's own set), drawn in a single colour.
 * The outlines live in `src/assets/icons.generated.ts`; to add an icon, name it in
 * tools/wireframes/trackfit.icons.json and run the tool again.
 */
export function Icon({ name, size = 24, color = colors.text }: Props) {
  const icon: IconShape = iconData[name];
  const clipped = icon.paths.some((p) => p.clip);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${icon.size} ${icon.size}`} accessibilityElementsHidden importantForAccessibility="no">
      {clipped ? (
        <Defs>
          {icon.paths.map((p, i) =>
            p.clip ? (
              <ClipPath key={i} id={`icon-${name}-${i}`}>
                <Path d={p.clip} />
              </ClipPath>
            ) : null,
          )}
        </Defs>
      ) : null}
      {icon.paths.map((p, i) => (
        <Path
          key={i}
          d={p.d}
          fill={color}
          fillRule={p.evenOdd ? 'evenodd' : 'nonzero'}
          opacity={p.opacity}
          clipPath={p.clip ? `url(#icon-${name}-${i})` : undefined}
        />
      ))}
    </Svg>
  );
}
