const { getDefaultConfig } = require('expo/metro-config');

/**
 * Expo's defaults, plus `.wasm` as an asset. Skia on the web needs CanvasKit's wasm file. Bundling it as
 * an asset gives it a hashed name under `assets/` in the web export, the path the live server already
 * serves, with the base URL (`/demo`) applied. See `src/features/garden/scene/skiaWeb.tsx`.
 */
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm');

module.exports = config;
