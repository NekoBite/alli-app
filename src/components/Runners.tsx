import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

type Props = { width?: number };

// Fixed illustration colours: the pair stands on the brand-green stage in both themes, so they do not follow it.
const SKIN_HIM = '#C98F63';
const SKIN_HER = '#E2AE85';
const HAIR = '#22201F';
const TEE = '#F7F8F7';
const DARK = '#262A31';
const TANK = '#FFC94D';
const SOLE = '#0E7C4A';

/**
 * The front page's two runners, a guy and a girl, standing side by side in sportswear on the brand-green stage:
 * flat shapes, no faces, so they read at any size. Drawn as SVG, so it is crisp on every screen and costs no download.
 */
export function Runners({ width = 300 }: Props) {
  const height = (width * 340) / 300;
  return (
    <Svg width={width} height={height} viewBox="0 0 300 340" accessibilityLabel="Two ALLI runners, a man and a woman, standing side by side">
      {/* Behind them: a soft disc and part of a step ring. */}
      <Circle cx={150} cy={175} r={132} fill="#FFFFFF" fillOpacity={0.14} />
      <Circle cx={150} cy={175} r={112} fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={10} strokeLinecap="round" strokeDasharray="520 704" transform="rotate(130 150 175)" />
      <Ellipse cx={150} cy={312} rx={104} ry={9} fill="#000000" fillOpacity={0.14} />

      {/* Him */}
      <G>
        <Path d="M76 150 L86 152 L86 202 Q81 209 76 202 Z" fill={SKIN_HIM} />
        <Path d="M134 152 L144 150 L144 202 Q139 209 134 202 Z" fill={SKIN_HIM} />
        <Rect x={103} y={86} width={14} height={14} rx={4} fill={SKIN_HIM} />
        <Path d="M80 106 Q82 97 93 96 L127 96 Q138 97 140 106 L146 150 L134 154 L132 136 L132 192 L88 192 L88 136 L86 154 L74 150 Z" fill={TEE} />
        <Path d="M102 118 L110 108 L118 118 L114 118 L110 113 L106 118 Z" fill={SOLE} />
        <Path d="M88 190 L132 190 L134 234 L113 234 L110 214 L107 234 L86 234 Z" fill={DARK} />
        <Path d="M92 234 L106 234 L105 297 L94 297 Z" fill={SKIN_HIM} />
        <Path d="M114 234 L128 234 L126 297 L115 297 Z" fill={SKIN_HIM} />
        <Path d="M88 296 L107 296 Q110 305 104 307 L84 307 Q82 299 88 296 Z" fill={TEE} />
        <Path d="M113 296 L132 296 Q138 299 136 307 L116 307 Q110 305 113 296 Z" fill={TEE} />
        <Rect x={83} y={305} width={23} height={4} rx={2} fill={SOLE} />
        <Rect x={114} y={305} width={23} height={4} rx={2} fill={SOLE} />
        <Circle cx={110} cy={68} r={21} fill={SKIN_HIM} />
        <Path d="M89 66 Q89 43 110 43 Q131 43 131 64 Q124 54 110 55 Q97 55 89 66 Z" fill={HAIR} />
      </G>

      {/* Her */}
      <G>
        <Path d="M164 118 L172 116 L172 196 Q167 203 162 196 Z" fill={SKIN_HER} />
        <Path d="M208 116 L216 118 L226 150 L212 174 L205 168 L216 150 Z" fill={SKIN_HER} />
        <Path d="M206 70 Q228 80 219 116 Q212 100 203 88 Z" fill={HAIR} />
        <Rect x={184} y={101} width={12} height={13} rx={4} fill={SKIN_HER} />
        <Path d="M170 116 Q176 111 184 112 L196 112 Q204 111 210 116 L212 178 L168 178 Z" fill={TANK} />
        <Path d="M168 176 L212 176 L210 297 L196 297 L190 216 L184 297 L170 297 Z" fill={DARK} />
        <Path d="M166 296 L186 296 Q189 305 183 307 L162 307 Q160 299 166 296 Z" fill={TEE} />
        <Path d="M194 296 L214 296 Q220 299 218 307 L197 307 Q191 305 194 296 Z" fill={TEE} />
        <Rect x={161} y={305} width={24} height={4} rx={2} fill={SOLE} />
        <Rect x={196} y={305} width={24} height={4} rx={2} fill={SOLE} />
        <Circle cx={190} cy={85} r={19} fill={SKIN_HER} />
        <Path d="M171 85 Q170 62 190 62 Q210 62 209 83 Q202 72 190 72 Q178 72 171 85 Z" fill={HAIR} />
      </G>
    </Svg>
  );
}
