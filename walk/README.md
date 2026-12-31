# ALLI Walk

The edition of ALLI for an app store: it counts your steps, records a route when you want one, and keeps a streak. It has no account, no
server, no stars, no ALLI and no money, and the live app at alliapp.io does not change because of it.

Set `EXPO_PUBLIC_EDITION=walk` and every Expo command works on this edition instead:

| | |
|---|---|
| Try it in a browser, with a made-up walk | `EXPO_PUBLIC_EDITION=walk EXPO_PUBLIC_MOCK_SENSORS=on npx expo start --web` |
| Check that nothing about money is in it | `EXPO_PUBLIC_EDITION=walk npx expo export --platform android --no-bytecode --output-dir dist-walk`, then `node walk/check-bundle.mjs dist-walk` |
| Get an APK | Every pull request that touches it builds one and takes a walk with it: Actions › ALLI Walk › `alli-walk-apk-arm64-v8a` |
| Get the iPhone app | The same: Actions › ALLI Walk for iPhone. `alli-walk-iphoneos` is unsigned, so it installs nowhere until an Apple developer account signs it |
| Build an APK yourself (needs the Android SDK) | `EXPO_PUBLIC_EDITION=walk node walk/prepare.mjs android`, then `./gradlew assembleRelease` in `android/` |
| Build the iPhone app yourself (needs a Mac) | `EXPO_PUBLIC_EDITION=walk node walk/prepare.mjs ios`, `pod install` in `ios/`, then Xcode |
| Take a test walk with it | `node walk/device-check.mjs <app.apk> <folder>` on an Android connected to adb, `node walk/iphone-check.mjs <ALLIWalk.app> <folder>` on an iPhone simulator |

## How it stays clean

- Its screens are in `walk/app`, its own code in `walk/src`. It shares the look, the recorder and the animations in `src/`.
- `metro-resolver.js` stops the build if anything it uses imports the wallet, garden, market, referral, membership, account or API code.
- `check-bundle.mjs` reads the finished bundle for words like USDT or withdraw.
- The Android app has no permission to use the internet. Neither app asks for location "all the time", and the iPhone build fails if a library adds a permission or a background mode (`with-lean-plist.js`).

## Counting steps

Nothing has to be started. On Android three sources work together, and `src/steps.ts` never adds a step twice:

1. **The phone's step sensor**, the one that decides. `modules/alli-step-counter` keeps it on with a foreground service, also after the app is closed or the phone restarts: Android switches the sensor off for an app in the background. Settings › Count my steps turns the service off.
2. **The movement of the phone**, while the app is on the screen. The sensor is up to ten seconds late and ignores the first steps; the detector the website uses shows them at once, and the sensor's count then takes their place.
3. **The step record Google Play services keeps on the phone** (Recording API, no account, nothing leaves the phone). It makes up for a phone that closed the app to save battery.

An iPhone counts by itself, whatever happens to the app, and keeps seven days. ALLI Walk reads that.

Settings › **Step check** shows on one screen what each source says, whether the service runs, the battery setting, and why Android closed the app the last times. Ask for a screenshot of it when somebody's steps are missing.

An emulator has no step sensor, so the x86_64 APK in CI is built with `-PalliMadeUpSteps=true`: a made-up walker who
goes through the same service. The APK for phones is checked not to have it.

A recorded walk's steps are part of the day's count and are not added again. The flame needs 1,000 steps a day.

## Data

Steps, walks and routes are stored on the phone only. Settings › Erase everything removes them all. There is no
account, so there is none to delete, and nothing moves to a new phone.

## Before the first upload to a store

These need a decision or a person, and cannot be changed later or done in code:

- The app id, `io.alliapp.walk`, is permanent once published. So is the choice of who owns the developer account.
- The signing key: made and kept by the owner, never in this repository. An APK built as above uses the public debug key.
- A public web page with the privacy policy, and a contact address.
- In the Play Console, both foreground services have to be declared: `health` counts steps, `location` records a route.
- A walk with a locked screen on two or three real phones. An emulator can check the route, but has no step sensor.
