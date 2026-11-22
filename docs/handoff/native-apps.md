# Handoff: native ALLI app downloads (Android APK, iPhone)

_Verified 2026-11-22 on `main` @ `264de42` (same tree as `d745bfc`): `npx jest` 359 passed, `tsc --noEmit` and
`eslint .` clean, CI green on NekoBite/alli-app#53. Server side (NekoBite/ALLIAPP-Current `main` @ `9c300f7`):
`npm test` 188 passed against MariaDB, CI green. **No native binary has ever been built or run on a phone.**_

## Orientation

**The goal:** let members install the ALLI app on their phone instead of using the home-screen web app, so runs
keep counting steps with the screen locked. A browser cannot read motion with the screen off; the native app can.
- **Android:** a signed APK downloaded straight from alliapp.io ("install unknown apps" once). The owner wants this.
- **iPhone:** there is no direct install. Options are TestFlight (up to 10,000 testers by link, builds expire after
  90 days) or the App Store. Both need an Apple Developer account (US$99/year), which the owner has not confirmed.

**The blocker:** the live mode (`EXPO_PUBLIC_DATA_SOURCE=allirun`) was written for the web build only. A native
build today cannot sign in to alliapp.io. It would work in demo mode only. See "Not built" below.

**What runs where:**
- This repo is the app: Expo 57, React Native 0.86, expo-router.
- The live back end is NekoBite/ALLIAPP-Current (Fastify + MariaDB) at **https://alliapp.io**. The back office is
  at admin.allicoin.io.
- This repo's `server/` is a different back end (the `/v1` API). ALLI Run does not use it.

**See the app in this sandbox (web only):**
```bash
EXPO_PUBLIC_DATA_SOURCE=mock npx expo export --platform web --output-dir /tmp/web && npx serve -s /tmp/web
```
The sandbox has no Android SDK and no Xcode, so native builds cannot run here. See "Where to start".

## The map

- **`app.json`**
  - Bundle id and package `xyz.trilumi.alli`, URL scheme `alli`, display name "Alli".
  - iOS background mode `location`.
  - Android: background location, `ACTIVITY_RECOGNITION` and foreground-service permissions.
  - **No `icon` is set.**
- **`src/config/env.ts`:** `apiUrl` is `''` when the data source is `allirun` (same-origin web). A native allirun
  build needs `https://alliapp.io` here.
- **`src/services/api/client.ts`:** `cookieSession = isAllirun`. With it, no `Authorization` header is sent; the
  session is the server's httpOnly `sid` cookie.
- **`src/services/api/allirun.ts`:** every live-site call.
  - `googleSignInUrl()` returns a relative `/api/auth/google` URL.
  - `saveWalletAddress()` is at line ~241.
  - `GOOGLE_ERRORS` maps the `?e=` codes.
- **`app/sign-in.tsx`, `LiveProviders`:** the Google button calls `globalThis.location.assign(...)`. This is web
  only, so on a phone it does nothing.
- **`src/features/auth/oauth.ts`:** native PKCE sign-in, written for the `/v1` back end (`POST /v1/auth/oauth`).
  It is **not** wired to ALLI Run.
- **`app/onboarding/wallet.tsx`**
  - The sign-up wallet is created in the app with `Wallet.createRandom()` (line ~118) and shown once for backup.
  - Only the address goes to the server; the key is dropped.
  - It needs `react-native-get-random-values`, imported in `src/polyfills.ts`.
- **Locked-screen counting (native):**
  - `src/features/run/pedometer.ts` is expo-sensors.
  - `src/features/run/background.ts` is the background location task, which keeps the process alive.
  - `src/features/run/useRunSession.ts` (`syncFromBackground`, ~line 270): on iOS, asks
    `Pedometer.getStepCountAsync` for steps counted while locked.
- **Web-only counterparts** (keep working, do not regress): `src/features/run/pedometer.web.ts` (screen wake lock
  plus a muted-video fallback), `src/features/run/screenOff.ts`, and the notice in `app/run/active.tsx`.
- **README:** "Native builds" (`npx expo prebuild`, `npx eas build`) and "4. Background recording: built,
  unverified on a device".
- **`.github/workflows/ci.yml`:** the "Bundle (android)" and "Bundle (ios)" jobs only `expo export` the JS bundle.
  They are **not** native builds.
- **Server (ALLIAPP-Current):**
  - `src/app.js:57` reads the session from the cookie only.
  - `src/routes/auth.js` (`startSession`, and the Google redirect flow at `/api/auth/google` and `/callback`).
  - `src/services/google.js`: Web OAuth client, redirect `PUBLIC_URL/api/auth/google/callback`.
  - `GET /api/public/info` carries `googleEnabled`.

## Invariants

- **Steps are paid from raw samples, recomputed on the server** (`creditStepSamples`, same function both sides).
  The native app must send the samples, not a total. If it sent a total, a modified app could mint stars.
- **The wallet's private key never leaves the phone.** The server stores the address only. Sending the key or
  phrase would make ALLI Run custodian of keys it promised members it does not hold.
- **The web session must stay an httpOnly cookie.** If you add a bearer token for native, accept it *in addition
  to* the cookie, and never return it to the web build. A token in web JS can be stolen by any XSS.
- **Pick the Android signing key once and keep it forever.** Android only installs an update signed with the same
  key. Lose it, and every member must uninstall (losing local run history) and reinstall. Keep the keystore and
  passwords outside git: a GitHub secret plus an offline backup with the owner.
- **The package / bundle id is permanent after the first release.** `xyz.trilumi.alli` (Trilumi was the earlier
  project name) is what the app carries now. A change later means a different app. Confirm it with the owner
  before the first build.
- **Changes to shared app code reach alliapp.io only through a rebuild of ALLIAPP-Current's `web/`.** Run
  `scripts/build-web.sh ../alli-app`, commit `web/`, then deploy. The deploy does not rebuild it. This is how the
  site ran a 20 Nov build for days.

## Decisions already made

- **Android ships as a direct APK from alliapp.io first.** Google Play may come later.
- **iPhone:** TestFlight or the App Store only. Apple tends to scrutinise "earn" apps with crypto rewards and
  referral commissions, so expect review questions.
- **Google sign-in on the server is live** (set up 2026-11-22):
  - Web application OAuth client, redirect `https://alliapp.io/api/auth/google/callback`.
  - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are in the server's `.env`.
  - Staff cannot use Google.
- **Open, asked but not answered:**
  1. Build route:
     - GitHub Actions on ubuntu: `expo prebuild`, then `./gradlew assembleRelease`, signed with a keystore from
       secrets, no Expo account. **This is the recommendation.**
     - EAS Build: needs an Expo account.
  2. Who makes the keystore.
  3. Whether an Apple Developer account exists.

## Not built (the work, roughly in order)

1. **Base URL.** Native allirun builds call `https://alliapp.io`:
   - set `EXPO_PUBLIC_API_URL` and use it when `Platform.OS !== 'web'`;
   - keep `''` on web.
2. **Session on native.**
   - The server reads `req.cookies.sid` only. React Native's fetch keeps cookies, but persistence across app
     restarts has not been verified on either OS.
   - **Recommended:**
     - the server also accepts `Authorization: Bearer <token>` (same `sessions` table);
     - the auth endpoints return the token in the body for app clients;
     - the app keeps it in the keychain (`src/services/storage/secure.ts`, `SECURE_KEYS.session`), as the `/v1`
       path does;
     - sign-out deletes it.
3. **Google on native.** The web redirect leaves the session cookie in the system browser, not the app.
   - **Recommended:**
     - the app opens `https://alliapp.io/api/auth/google?app=1` with
       `WebBrowser.openAuthSessionAsync(..., 'alli://auth')`;
     - the server's callback redirects to `alli://auth?c=<one-time code>` (short expiry, single use);
     - the app swaps the code for a session token.
   - This reuses the existing Web client.
   - The alternative, native Android/iOS OAuth clients with the app doing PKCE, needs new Google clients and a new
     server exchange.
4. **Email-code and password sign-in** should work once 1 and 2 are done; test them first.
5. **APK build and download.**
   - A CI workflow builds and signs the APK, then attaches it to a GitHub Release.
   - alliapp.io gets a `/download` page linking it, served from ALLIAPP-Current. **Do not commit APKs to git**:
     each is ~50–80 MB.
6. **Updates for a sideloaded APK.** Nothing updates it automatically. Planned approach:
   - add `android: { latest, url, minSupported }` to `/api/public/info`;
   - have the app prompt when it is out of date.
7. **App icon and splash images.** None are set in `app.json`.
8. **Invite links in the app.** `/r/<username>` is web only. Deep links (`alli://r/…`) are optional.
9. **On-device proof of background counting.** README §4 says unverified. It needs a real walk with the phone
   locked in a pocket, on both OSes.
10. **iPhone:** App Store Connect record, TestFlight build, privacy labels (location, motion, email).

## Traps

- **No native build here.** This sandbox has no Android SDK or Xcode, and installing a new package via `npx` was
  once refused by the session's auto-mode safety check. Native builds must happen in CI, EAS, or on the owner's
  machine. Plan for the owner, or a tester, to install and try each build.
- **CI "Bundle (android/ios)" passing proves the JS bundles.** It says nothing about Gradle, Xcode, permissions
  or signing.
- **Code paths under `isAllirun` assume a browser.** Look for `globalThis.location`, `window`, relative URLs and
  `secure.web.ts` (sessionStorage). Grep before assuming a live-mode path works natively.
- **`redirect_uri_mismatch` from Google** means the server's `PUBLIC_URL` and the client's registered URI differ
  (scheme, host or trailing slash).
- **Android 10+ asks for `ACTIVITY_RECOGNITION` at runtime.** Without it the pedometer silently reports nothing.
  `useRunSession.ts:393` calls `Pedometer.requestPermissionsAsync()` when a run starts. Not yet seen working on a
  phone.
- **Background location on Android** needs the foreground-service notification, which `background.ts` sets.
  Google Play would also need a policy declaration. A direct APK does not.
- **The owner deploys merged PRs only.** Say exactly which PR must be merged, in which repo, and whether `web/`
  needs a rebuild.

## Where to start

Begin with **items 1 and 2 server-first** in ALLIAPP-Current: bearer-token support next to the cookie, plus tests.
That part is fully testable in this sandbox. Then point the native app at it and add the Google one-time-code
handoff. Before building anything, ask the owner the three open questions above and confirm the package id. Then
add the CI APK workflow, so the owner can install a build on an Android phone and walk with it locked.
