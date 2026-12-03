import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

import { Button } from '@/components';

/** The word, then each fruit in turn, then the word again. */
export const STATEMENT_FACES: readonly string[] = ['Statement', '🍎', '🍊', '🥭', '🍒', '💎'];

/** How long each face stays. The word stays a little longer so it can be read. */
export const faceMs = (i: number) => (i === 0 ? 3200 : 900);

type Props = { onPress: () => void };

/**
 * The Statement button: it says "Statement", turns into one fruit after another, and goes back to the word. A small pop
 * marks each change. With reduced motion on it stays the word.
 */
export function StatementButton({ onPress }: Props) {
  const [face, setFace] = useState(0);
  const [still, setStill] = useState(false);
  const [pop] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setStill(v)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (still) return;
    const timer = setTimeout(() => setFace((f) => (f + 1) % STATEMENT_FACES.length), faceMs(face));
    return () => clearTimeout(timer);
  }, [face, still]);

  useEffect(() => {
    if (still || face === 0) return;
    pop.setValue(0.82);
    Animated.timing(pop, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(2)), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [face, still, pop]);

  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <Button label={still ? 'Statement' : STATEMENT_FACES[face]!} accessibilityLabel="Statement" variant="secondary" size="sm" onPress={onPress} style={{ minWidth: 112 }} />
    </Animated.View>
  );
}
