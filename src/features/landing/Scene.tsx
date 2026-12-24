import { LinearGradient } from 'expo-linear-gradient';
import { memo, useId, useMemo } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion, type CSSAnimationKeyframes } from 'react-native-reanimated';
import Svg, { Path, SvgXml } from 'react-native-svg';

import { SPRITES, type Picture, type SceneActor } from './scenes';

/**
 * A theme's animated picture: the sky, the ground and its characters (a runner in a Santa hat, a dragon, fireworks…).
 * Decoration only: hidden from screen readers, never in the way of a tap, and a still picture for reduced motion. The
 * motions are the same as on the websites (`move` in the framework's festive.js).
 *
 * The loops are Reanimated's CSS animations: real CSS on the web and native on phones, so they cost no JavaScript.
 */

export const hidden = { 'aria-hidden': true, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

const fill = StyleSheet.absoluteFill;

type Loop = {
  frames: CSSAnimationKeyframes;
  /** Milliseconds for one pass, and milliseconds already gone by at the start. */
  ms: number;
  gone?: number;
  back?: boolean;
  ease?: 'linear' | 'ease-in-out' | 'ease-out';
  /** Play once and stay at the end, instead of for ever. */
  once?: boolean;
};

/** The style that runs a loop for ever; `moving` false holds it where it is. */
export const loop = ({ frames, ms, gone = 0, back, ease = 'linear', once }: Loop, moving: boolean) =>
  ({
    animationName: frames,
    animationDuration: ms,
    animationDelay: -Math.round(gone),
    animationIterationCount: once ? 1 : ('infinite' as const),
    animationFillMode: once ? ('both' as const) : ('none' as const),
    animationTimingFunction: ease,
    animationDirection: back ? 'alternate' : 'normal',
    animationPlayState: moving ? 'running' : 'paused',
  }) as const;

/** One drawing of the scene file. */
export const Sprite = memo(function Sprite({ name, height }: { name: string; height: number }) {
  const s = SPRITES[name];
  const id = useId();
  // Every copy gets its own gradient names: on the web, one that points into a hidden page would draw nothing.
  const xml = useMemo(() => (s ? `<svg viewBox="0 0 ${s.w} ${s.h}">${ownIds(s.svg, id)}</svg>` : null), [s, id]);
  return s ? <SvgXml xml={xml} width={(height * s.w) / s.h} height={height} /> : null;
});

const ownIds = (svg: string, id: string) => {
  const mark = id.replace(/\W/g, '');
  return svg.replace(/\bid="([^"]+)"/g, `id="$1-${mark}"`).replace(/url\(#([^)]+)\)/g, `url(#$1-${mark})`);
};

type SceneProps = { picture: Picture; width: number; height: number; /** False holds it still, e.g. while it is scrolled away. */ active?: boolean; /** Smaller characters, still standing where they stood, for a picture with something in front of it. */ cast?: number; style?: ViewStyle };

export function Scene({ picture, width, height, active = true, cast: size = 1, style }: SceneProps) {
  const still = useReducedMotion();
  const id = useId();
  const ground = useMemo(() => `<svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice">${ownIds(picture.ground, id)}</svg>`, [picture, id]);
  if (!width || !height) return null;
  const cast = (back: boolean) =>
    picture.actors.map((a, i) =>
      !!a.back !== back || (a.wide && width / height < 2.2) ? null : <Actor key={i} a={a} size={size} W={width} H={height} still={still} active={active} />,
    );
  return (
    <View pointerEvents="none" style={[{ width, height, overflow: 'hidden' }, style]} {...hidden}>
      <LinearGradient colors={picture.sky} style={fill} />
      {cast(true)}
      <SvgXml xml={ground} width={width} height={height} style={fill} />
      {cast(false)}
    </View>
  );
}

/** Ends a picture in a soft hill of the page's own colour; `top` is where the picture ends. */
export function Hill({ width, top, color }: { width: number; top: number; color: string }) {
  const rise = Math.min(34, width * 0.07);
  return (
    <Svg width={width} height={rise + 2} style={{ position: 'absolute', left: 0, top: top - rise }} {...hidden}>
      <Path d={`M0 0 Q${width / 2} ${rise * 2} ${width} 0 V${rise + 2} H0 Z`} fill={color} />
    </Svg>
  );
}

const Actor = memo(function Actor({ a, size, W, H, still, active }: { a: SceneActor; size: number; W: number; H: number; still: boolean; active: boolean }) {
  const sprite = SPRITES[a.s];
  if (!sprite) return null;
  const h = (H * a.h * size) / 100;
  const w = (h * sprite.w) / sprite.h;
  const left = (W * a.x) / 100 - w / 2;
  const { box, body, origin } = still ? {} as Moves : movesOf(a, left, w, h, W, H);
  return (
    <Animated.View style={[{ position: 'absolute', left, top: (H * (a.y + a.h / 2)) / 100 - h, width: w, height: h }, box && loop(box, active)]}>
      <Animated.View style={[{ width: w, height: h }, origin ? { transformOrigin: origin } : null, body && loop(body, active)]}>
        <View style={a.flip ? { transform: [{ scaleX: -1 }] } : undefined}>
          <Sprite name={a.s} height={h} />
        </View>
      </Animated.View>
    </Animated.View>
  );
});

/** `box` moves the character over the picture, `body` moves it in its place. */
type Moves = { box?: Loop; body?: Loop; origin?: string };

const FLUTTER = [[0, 0], [0.05, -0.1], [0.11, 0.02], [0.06, 0.12], [-0.03, 0.06], [-0.07, -0.05], [0, 0]] as const;

function movesOf(a: SceneActor, left: number, w: number, h: number, W: number, H: number): Moves {
  const ms = (a.t ?? 4) * 1000;
  const gone = (a.d ?? 0) * 1000;
  const turn = (deg: number): Loop => ({
    frames: { from: { transform: [{ rotate: `${-deg}deg` }] }, to: { transform: [{ rotate: `${deg}deg` }] } },
    ms: ms / 2,
    gone,
    back: true,
    ease: 'ease-in-out',
  });
  const breathe = (scale: number, opacity: number): Loop => ({
    frames: { from: { transform: [{ scale: 1 }], opacity: 1 }, to: { transform: [{ scale }], opacity } },
    ms: ms / 2,
    gone,
    back: true,
    ease: 'ease-in-out',
  });
  const upDown = (from: number, to: number, time: number): Loop => ({
    frames: { from: { transform: [{ translateY: from }] }, to: { transform: [{ translateY: to }] } },
    ms: time,
    gone,
    back: true,
    ease: 'ease-in-out',
  });

  switch (a.m) {
    case 'cross':
    case 'run': {
      let from = -left - w * 1.1;
      let to = W - left + w * 0.1;
      let part = -from / (to - from);
      if (a.rev) {
        [from, to] = [to, from];
        part = 1 - part;
      }
      const box: Loop = { frames: { from: { transform: [{ translateX: from }] }, to: { transform: [{ translateX: to }] } }, ms, gone: gone + part * ms };
      if (a.m === 'cross') return { box, body: upDown(-H * 0.02, H * 0.02, 1500) };
      return {
        box,
        body: {
          frames: { from: { transform: [{ translateY: 0 }, { rotate: '3deg' }] }, to: { transform: [{ translateY: -h * 0.24 }, { rotate: '-7deg' }] } },
          ms: 270,
          back: true,
          ease: 'ease-out',
        },
      };
    }
    case 'bob':
      return { box: upDown(H * 0.015, -H * 0.03, ms / 2) };
    case 'sway':
      return { body: turn(7), origin: '50% 0%' };
    case 'lean':
      return { body: turn(4), origin: '50% 100%' };
    case 'spin':
      return { body: { frames: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } }, ms, gone } };
    case 'pulse':
      return { body: breathe(1.06, 0.86) };
    case 'twinkle':
      return { body: breathe(0.6, 0.2) };
    case 'rise': {
      const y = (share: number) => ({ transform: [{ translateY: H * (0.3 - 1.1 * share) }] });
      return { box: { frames: { '0%': { ...y(0), opacity: 0 }, '15%': { ...y(0.15), opacity: 1 }, '80%': { ...y(0.8), opacity: 1 }, '100%': { ...y(1), opacity: 0 } }, ms, gone } };
    }
    case 'burst': {
      const at = (scale: number, opacity: number) => ({ transform: [{ scale }], opacity });
      return { body: { frames: { '0%': at(0.05, 0), '8%': at(0.3, 1), '40%': at(1, 1), '75%': at(1.1, 0), '100%': at(1.1, 0) }, ms, gone } };
    }
    case 'flutter':
      return {
        box: {
          frames: Object.fromEntries(FLUTTER.map(([x, y], i) => [`${Math.round((i / (FLUTTER.length - 1)) * 1000) / 10}%`, { transform: [{ translateX: x * W }, { translateY: y * H }] }])),
          ms,
          gone,
          ease: 'ease-in-out',
        },
        body: { frames: { from: { transform: [{ scaleX: 1 }] }, to: { transform: [{ scaleX: 0.55 }] } }, ms: 220, back: true, ease: 'ease-in-out' },
      };
    default:
      return {};
  }
}
