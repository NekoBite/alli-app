import { useEffect, type ReactNode } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
// @ts-expect-error React Native ships no types for it.
import PressSignals from 'react-native/Libraries/Pressability/PressabilityPerformanceEventEmitter';

const isOn = process.env.EXPO_PUBLIC_TOUCH_DIARY === 'on';

// An error, because a release build keeps nothing else for the system's log.
const write = (line: string) => console.error(`TOUCH ${Date.now() % 1_000_000} ${line}`);
const note = (what: string) => (event: GestureResponderEvent) => {
  const { pageX, pageY, timestamp } = event.nativeEvent;
  write(`${what} ${Math.round(pageX)},${Math.round(pageY)} at ${Math.round(timestamp)}`);
};

/** Only in the build that `iphone-check` tries out: writes down which touches reach the app and what the buttons make of them. */
export function TouchDiary({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!isOn) return;
    const signal = (event: { signal: string }) => write(`button ${event.signal}`);
    PressSignals.addListener(signal);
    let last = Date.now();
    const beat = setInterval(() => {
      const now = Date.now();
      if (now - last > 120) write(`JavaScript stood still for ${now - last} ms`);
      last = now;
    }, 20);
    return () => {
      PressSignals.removeListener(signal);
      clearInterval(beat);
    };
  }, []);
  if (!isOn) return children;
  return (
    <View style={{ flex: 1 }} onTouchStart={note('down')} onTouchMove={note('move')} onTouchEnd={note('up')} onTouchCancel={note('cancelled')}>
      {children}
    </View>
  );
}
