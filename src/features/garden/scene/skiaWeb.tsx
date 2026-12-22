import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { Asset } from 'expo-asset';
import { Component, type ComponentType, type ReactNode } from 'react';

import { reportError } from '@/services/errorReport';

/**
 * Web only: imported by `.web.tsx` files, never on iOS or Android.
 *
 * Skia on the web draws through CanvasKit, an 8 MB wasm file (3.2 MB gzipped). Metro bundles it as an
 * ordinary hashed asset (`metro.config.js` adds the extension). The web export therefore puts it under
 * `assets/` next to the fonts, which the live server already serves with a long cache. The `/demo` base
 * URL is applied for us, and nothing has to be copied by hand.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CANVASKIT_WASM: number = require('canvaskit-wasm/bin/full/canvaskit.wasm');

const locateFile = () => Asset.fromModule(CANVASKIT_WASM).uri;

type BoundaryProps = { fallback: ReactNode; children: ReactNode };

/** A browser that cannot load CanvasKit (wasm blocked, too old, out of memory) gets `fallback`, not a blank page. */
class LoadFailure extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Skia could not load in this browser, so the garden shows its fallback.', error);
    void reportError(error, 'handled');
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

type Props<P extends object> = {
  /** A dynamic import of the Skia component, so Skia itself loads only after CanvasKit is ready. */
  load: () => Promise<{ default: ComponentType<P> }>;
  props: P;
  /** Shown while CanvasKit downloads; keep it the same size as the scene so nothing jumps. */
  loading: ReactNode;
  /** Shown if CanvasKit cannot load. */
  failed: ReactNode;
};

/**
 * Renders a Skia component on the web. CanvasKit is fetched the first time any of these mounts, and is
 * then shared by every later one.
 */
export function SkiaWeb<P extends object>({ load, props, loading, failed }: Props<P>) {
  return (
    <LoadFailure fallback={failed}>
      <WithSkiaWeb<P>
        opts={{ locateFile }}
        getComponent={load}
        componentProps={props as never}
        fallback={loading}
      />
    </LoadFailure>
  );
}
