/** ALLI Walk leaves out native libraries it never calls (the Expo ones are listed in walk/prepare-android.mjs). */
const unused = { platforms: { android: null, ios: null } };

module.exports =
  process.env.EXPO_PUBLIC_EDITION === 'walk'
    ? { dependencies: { '@shopify/react-native-skia': unused, 'react-native-get-random-values': unused } }
    : {};
