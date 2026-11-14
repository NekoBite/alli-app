/**
 * app.json, plus the path the web build is served under. The live ALLI Run site serves the real app
 * at its root and the investor demo at /demo, so the demo is built with EXPO_BASE_URL=/demo.
 * Native builds ignore it.
 */
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
