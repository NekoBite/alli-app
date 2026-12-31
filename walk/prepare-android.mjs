/**
 * Generates android/ for ALLI Walk: EXPO_PUBLIC_EDITION=walk node walk/prepare-android.mjs
 *
 * The member app leaves out alli-step-counter, and ALLI Walk the modules listed below. Expo reads that from
 * package.json only, there and again while Gradle builds, so this writes them into package.json. Do not commit that: `git checkout package.json` afterwards.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const UNUSED = ['expo-clipboard', 'expo-crypto', 'expo-image-loader', 'expo-image-picker', 'expo-secure-store', 'expo-web-browser'];

if (process.env.EXPO_PUBLIC_EDITION !== 'walk') throw new Error('Set EXPO_PUBLIC_EDITION=walk first.');

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.expo = { ...pkg.expo, autolinking: { ...pkg.expo?.autolinking, android: { exclude: UNUSED } } };
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

execFileSync('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', '--clean'], { stdio: 'inherit', shell: process.platform === 'win32' });

// Leave out the code and pictures nothing uses. The last value of a property counts.
appendFileSync(
  'android/gradle.properties',
  `
android.enableMinifyInReleaseBuilds=true
android.enableShrinkResourcesInReleaseBuilds=true
expo.gif.enabled=false
expo.webp.enabled=false
`,
);
