/**
 * Generates android/ or ios/ for ALLI Walk: EXPO_PUBLIC_EDITION=walk node walk/prepare.mjs <android|ios>
 * (ios/ only on a Mac, followed by `pod install` in it).
 *
 * The member app leaves out alli-step-counter, and ALLI Walk the modules listed below. Expo and Reanimated read their
 * settings from package.json only, there and again while the app is built, so this writes them into package.json. Do not
 * commit that: `git checkout package.json` afterwards.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const UNUSED = ['expo-clipboard', 'expo-crypto', 'expo-image-loader', 'expo-image-picker', 'expo-secure-store', 'expo-web-browser'];

const platform = process.argv[2];
if (platform !== 'android' && platform !== 'ios') throw new Error('Say android or ios.');
if (process.env.EXPO_PUBLIC_EDITION !== 'walk') throw new Error('Set EXPO_PUBLIC_EDITION=walk first.');

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.expo = { ...pkg.expo, autolinking: { ...pkg.expo?.autolinking, [platform]: { exclude: UNUSED } } };
/**
 * An iPhone hands a touch to JavaScript when its main thread has a moment to spare. Moving the pictures the usual way
 * lays out the page again for every frame, which can leave none, and then no button works. This moves the views
 * themselves. Its one drawback, that a moving view is harder to hit, does not matter: what moves is decoration.
 */
if (platform === 'ios') pkg.reanimated = { ...pkg.reanimated, staticFeatureFlags: { ...pkg.reanimated?.staticFeatureFlags, IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS: true } };
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

execFileSync('npx', ['expo', 'prebuild', '--platform', platform, '--no-install', '--clean'], { stdio: 'inherit', shell: process.platform === 'win32' });

// Leave out the code and pictures nothing uses. The last value of a property counts.
if (platform === 'android') {
  appendFileSync(
    'android/gradle.properties',
    `
android.enableMinifyInReleaseBuilds=true
android.enableShrinkResourcesInReleaseBuilds=true
expo.gif.enabled=false
expo.webp.enabled=false
`,
  );
}
