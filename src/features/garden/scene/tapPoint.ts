import type { GestureResponderEvent } from 'react-native';

type Rect = { left: number; top: number };
type Measurable = { getBoundingClientRect?: () => Rect } | null | undefined;
type LooseNativeEvent = { locationX?: number; locationY?: number; clientX?: number; clientY?: number; target?: Measurable };

/**
 * Where a tap landed, in the pressed element's own coordinates.
 *
 * iOS and Android report `locationX`/`locationY`. On the web, react-native-web passes `onPress` the
 * browser's click event, which has neither, so the point is measured from the element's rectangle.
 * Without this, every tap on the web garden missed the sparkles. Returns null when neither is
 * available.
 */
export function tapPoint(event: GestureResponderEvent): { x: number; y: number } | null {
  const native = event.nativeEvent as unknown as LooseNativeEvent;
  if (typeof native.locationX === 'number' && typeof native.locationY === 'number') {
    return { x: native.locationX, y: native.locationY };
  }
  if (typeof native.clientX !== 'number' || typeof native.clientY !== 'number') return null;
  const element = (event.currentTarget as unknown as Measurable) ?? native.target;
  const rect = element?.getBoundingClientRect?.();
  if (!rect) return null;
  return { x: native.clientX - rect.left, y: native.clientY - rect.top };
}
