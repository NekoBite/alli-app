/**
 * Pull to refresh for members who open the site from an icon on their phone's home screen. There is no browser bar there,
 * so no reload button, and the browser's own pull never starts because the page itself does not scroll (each screen's
 * ScrollView does). React Native Web draws no RefreshControl either.
 *
 * Pulling down from the top of any screen reloads the page: the figures are read again, and a new release of the site is
 * picked up. The member stays signed in and on the same screen. In an ordinary browser tab this does nothing.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, toast } from '@/components';
import { colors, spacing, themed } from '@/theme';
import { canPull, PULL_AT, pullDistance, startsPull } from './rules';

const fromHomeScreen = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true
  || ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => window.matchMedia?.(`(display-mode: ${mode})`).matches);

/** Nothing open, nothing being typed or sent, and everything under the finger already at its top. */
function atRest(target: EventTarget | null): boolean {
  if (!canPull(window.location.pathname)) return false;
  if (document.querySelector('[aria-modal="true"], [aria-busy="true"]')) return false;
  if (document.activeElement?.matches('input, textarea, select')) return false;
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) if (el.scrollTop > 0) return false;
  return true;
}

export function PullToRefresh() {
  const insets = useSafeAreaInsets();
  const [pull, setPull] = useState(0);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (!fromHomeScreen()) return;
    // Where the phone's browser does have a pull of its own here, only one of the two should run.
    document.documentElement.style.overscrollBehaviorY = 'none';
    let from: { x: number; y: number } | null = null;
    let pulling = false;
    let distance = 0;
    let done = false;

    const stop = () => {
      from = null;
      pulling = false;
      distance = 0;
      setPull(0);
    };
    const start = (e: TouchEvent) => {
      if (done) return;
      const t = e.touches[0];
      if (e.touches.length !== 1 || !t) return stop();
      from = atRest(e.target) ? { x: t.clientX, y: t.clientY } : null;
    };
    const move = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!from || !t || done) return;
      const dx = t.clientX - from.x;
      const dy = t.clientY - from.y;
      if (!pulling) {
        if (dx === 0 && dy === 0) return;
        if (!startsPull(dx, dy) || !e.cancelable) {
          from = null;
          return;
        }
        pulling = true;
      }
      e.preventDefault(); // not a scroll, nor the iPhone's bounce
      distance = pullDistance(dy);
      setPull(distance);
    };
    const end = () => {
      if (!pulling || done) return stop();
      const enough = distance >= PULL_AT;
      stop();
      if (!enough) return;
      // Reloading without a connection would leave a blank page with no way back.
      if (!navigator.onLine) return toast('No internet connection', 'error');
      done = true;
      setReloading(true);
      window.location.reload();
    };

    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', stop);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', stop);
    };
  }, []);

  if (!pull && !reloading) return null;
  const ready = pull >= PULL_AT;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + (reloading ? PULL_AT : pull) - 48 }]}>
      <View accessibilityLiveRegion="polite" style={styles.badge}>
        {reloading ? <ActivityIndicator size="small" color={colors.accent} /> : <Icon name={ready ? 'refresh' : 'arrowDown'} size={18} color={colors.accent} />}
        <Text variant="captionStrong">{reloading ? 'Refreshing…' : ready ? 'Let go to refresh' : 'Pull down to refresh'}</Text>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.modal,
  },
}));
