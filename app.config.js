/**
 * app.json, plus the path the web build is served under. The live ALLI APP site serves the real app
 * at its root and the investor demo at /demo, so the demo is built with EXPO_BASE_URL=/demo.
 * Native builds ignore it.
 */
const member = (config) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});

/** EXPO_PUBLIC_EDITION=walk builds ALLI Walk instead, the store edition (walk/README.md). */
module.exports = ({ config }) =>
  process.env.EXPO_PUBLIC_EDITION === 'walk' ? require('./walk/app.config')(member(config)) : member(config);
