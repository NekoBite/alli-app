# Handoff — the Garden (plant game), and taking it live

_Verified 2026-11-19 on `main` @ `0c941b3` (alli-app) and `80cc310` (ALLIAPP-Current):_
- _alli-app: typecheck 0 errors, lint clean, 339 jest tests pass (55 in the garden and quest suites),
  `server/` 141 tests pass against Postgres 16, CI run 82 on that commit green._
- _ALLIAPP-Current: 143 tests pass against MariaDB._

_**The Garden has never been played on a phone, and its Skia scenes have never rendered on the web.**
Logic is tested; touch and feel are not._

## Orientation

Two repos, one product:

- **ALLIAPP-Current** is production: Fastify + MariaDB at allirun.allicoin.io (back office at
  admin.allicoin.io/admin/).
- **alli-app** (this repo) is the Expo app. Until the store release (DUNS mid-December), it ships
  as a **web build** that ALLIAPP-Current serves at `/`, built with `EXPO_PUBLIC_DATA_SOURCE=allirun`.
- **The owner's rule:** anything in the app is also on the web.
- Read `ALLIAPP-Current/docs/handoff/live-site.md` next: it covers the server side, its conventions
  and how to run it.

**The game:** a player buys a seed and looks after one tree at a time, swiping between trees.

- **Three meters:** water, sun and soil. Each is stored as a level plus the moment it was set, and
  decays linearly.
  - Watering is free.
  - Sun fills after 100 taps on the tree in a day.
  - Soil takes fertiliser.
- **Every midnight the engine judges the tree.** Each meter above its line pays that night's
  stars. They appear as sparkles on the canopy, which the player taps to collect.
- **Death and lifespan:** two days at zero wilts a tree, five kill it, and every tree retires after
  30 days.
- **Two seed profiles:**
  - **USDT (premium) seeds** play the simple loop.
  - **ALLI seeds** play the low-carbon farm: weather conditions, practices won in three minigames,
    compost that matures overnight, and a carbon score that multiplies rewards.
- **A global weekly quest** gives the community a shared goal.

**Where it stands today:**
- **Mock mode** (`npm start` / `npm run web`): fully playable.
- **`server/`** (Postgres, `/v1/garden`): implemented and tested.
- **On the live site:** only a blurred preview behind a "Coming soon" cover. ALLIAPP-Current has no
  garden at all.

```bash
npm install && npm run web        # mock mode: a thirsty Acacia and a premium Mangrove with sparkles
```

## The map

The engine is pure, tested, and written to be imported by a server.

- **`src/features/garden/care.ts`:** the engine. Decay, thresholds, health, `settle` (the nightly
  judgement), every action, `carbonScore`, `plotView`, and `runBonus`.
- **`src/features/garden/rules.ts`:** every tunable as data. Status rules, the conditions, the
  practices, the fertilisers, and the minigames.
- **`src/features/garden/catalog.ts`:** the five seeds (price, currency, `starsPerDay`, `runBonus`).
  **These are placeholder numbers.**
- **`src/features/garden/types.ts`:** `Plot` is the stored shape; `PlotView` is what the UI reads.
- **`src/features/garden/scene/`:** the Skia stage.
  - `TreeStage.web.tsx` is a **text fallback**. This is what the live site would show today.
- **`src/features/garden/ui/TreePage.tsx`:** one tree, with its stage, meters, tap meter and actions.
- **`src/features/garden/minigames/`:** for each game, `*Logic.ts` (pure, tested), `*Scene.tsx` and
  `*Game.tsx`. Each Skia component has a `.web.tsx` fallback.
- **`src/features/quests/`:** the weekly quest maths and catalogue.
- **`src/services/api/garden.ts`:**
  - `GardenApi` is the interface.
  - `live` calls the Postgres server.
  - `mock` is the in-memory server.
  - Line 232: `gardenApi = usePreviewData ? mock : live`. `usePreviewData` is true for both mock
    and `allirun`, so **the live site plays the mock** behind the cover.
- **`src/services/api/allirun.ts`:** the adapter to the live back end. It has no garden yet; this is
  where `allirunGarden` goes. See how `allirunRun` maps the live API onto `RunApi`.
- **`src/components/ComingSoon.tsx`:** `comingSoon(Screen, …)` wraps the screens in
  `app/(tabs)/garden.tsx`, `app/garden/shop.tsx`, `plot/[id].tsx`, `minigame/[game].tsx` and
  `app/quests/weekly.tsx`. Remove the wrapper when a screen goes live.
- **`server/src/garden/service.ts`, `server/migrations/005_garden.sql`, `server/test/garden.test.ts`:**
  the reference server implementation. **Port from these.** It is not deployed anywhere.

## Invariants

- **Settle before you touch a plot, under the member's row lock.** `settle` replays every midnight
  since the last settle from the stored (level, at) pairs. If an action lands first, a tree is
  watered "in the past" and paid for a night it missed.
- **A status is a level plus a timestamp, never a current level.** Store a "current" level and it
  goes stale as the clock moves, and the server and the phone disagree.
- **The phone reports that an action happened, never what it is worth.**
  - No level, tap count, minigame score or star amount crosses the API.
  - The server accepts one sun fill per tree per day, and a minigame result only as win or lose.
  - Accept a number from the client and taps become a star printer.
  - Note the contrast: **the owner relaxed anti-cheat for steps** (the step limit is off), but that
    decision covered steps only.
- **The engine stays alias-free and React-free.** `care.ts`, `quests.ts` and what they import use
  relative paths. `server/tsconfig.json` lists each shared file by name; that list is the tripwire.
  The same rule matters for bundling the engine into ALLIAPP-Current.
- **`diedAt` is sticky.** Watering a dead tree must not bring it back.
- **Conditions and practices only touch the low-carbon (ALLI) profile.** A heatwave moving a
  premium tree's line would be a bug.
- **Stars on the live site are whole numbers.** These columns are integers: `users.stars INT
  UNSIGNED`, plus `star_entries`, the run rewards and the swap. The garden pays fractions (a Neem
  pays 0.05 a day). Writing a fraction into those columns truncates it silently. See the decisions
  below.
- **Every star change on the live site is a `star_entries` row in the same transaction as the
  `users.stars` update.** The kinds are an ENUM, so add `garden` in a migration. A balance written
  anywhere else makes the Run tab, the swap and the back office disagree.

## Decisions already made

- **Skia, not Unity and not a WebView.** The game is 2D procedural shapes, so Skia keeps it inside
  the Expo app and shares the stores.
- **One tree per page, sorted by need.** Pages re-sort only when the set of trees changes.
- **Growth stage comes from age; health comes from care.** The two are independent.
- **Sun is fed by taps, not steps.** That was the owner's call.
- **The run bonus is the best thriving tree's bonus**, not a sum of all trees.
- **The engine state is stored whole** (jsonb in the reference server) plus query columns. A column
  per field would become a second copy of the engine that drifts.
- **Weeks are UTC Monday, and close lazily on the first read afterwards.**
- **Minigames earn, they never pay.** A win grants compost or a practice, nothing more.
- **A seed lives 30 days on both tiers.** That was the owner's rule.
- **The art is placeholder, deliberately.** Any purchased pack must allow blockchain games; the best
  match, Seliel's Growable Trees, does not.
- **From the live-site work (see the server handoff):**
  - The app talks to the live back end through `allirun.ts` adapters mapped onto the app's own API
    interfaces. Screens stay unaware of which back end they use.
  - A feature the live back end lacks keeps its designed screen behind `comingSoon`. It is never
    faked.

## Open questions for the owner (ask before building the economics)

These are business decisions, not code decisions. Ask the user; do not guess.

1. **Seed prices and currency on the live site.** Members have two balances:
   - A custodial **USDT balance**: `ledger_entries`, paid out like memberships.
   - An in-app **ALLI balance**: `users.alli_balance`, filled by the star swap.

   The catalogue prices ALLI seeds in ALLI and premium seeds in USDT. Do seed purchases pay
   referral commission, as memberships do? The referral hub lists "garden" as coming soon.
2. **Garden rewards against whole stars.** A star is 1 USDT of ALLI on the live site, and the
   catalogue pays fractions.
   - **Option (a):** move live stars to hundredths. That means a migration of `users.stars` and
     `star_entries`, plus the swap's whole-star rule.
   - **Option (b):** keep a separate garden "sparkle" balance that pays whole stars as it fills.
   - (b) touches nothing that is live.
3. **What `runBonus` means now.** It was a multiplier on the old daily run quest. The live run pays
   a star per 200 steps. Should it become extra stars per reward, fewer steps per star, or nothing?
4. **Garden midnight.** Settling at UTC midnight is 07:00 in Thailand. The live daily star limit is
   also UTC. Is that acceptable, or does the owner want Bangkok midnight?
5. **The weekly quest:** is it in scope for the first live release?

## Deliberately not built

- **The Garden on the live server.** Nothing exists there yet: no tables, routes, admin page or
  adapter.
- **Skia on the web.** `npm run web` never loads CanvasKit (`LoadSkiaWeb`).
  - The live site is web-only until the store release, so **without this the live Garden would be
    words, not trees.**
  - `canvaskit-wasm` is in `node_modules` (Skia 2.6.2, Expo 57); the static export has to serve
    `canvaskit.wasm`.
  - Not attempted.
- **Payment for seeds and synthetic fertiliser.** The reference server plants for free while
  payments report closed. Fertiliser priced in stars does charge.
- **Random weather.** Only calendar conditions exist (`calendarConditions`).
- **A per-member timezone.**
- **Removing dead or retired trees.**
- **Sizing quest goals for the real player count.**
- **Attestation on garden routes.** There are rate limits only.

## Traps

- **The live site is a static web export.**
  - `ALLIAPP-Current/scripts/build-web.sh ../alli-app` builds `web/app` and `web/demo`, and both are
    committed to ALLIAPP-Current.
  - It refuses a dirty alli-app tree unless `ALLOW_DIRTY=1`.
  - Commit the app first so `web/BUILD` names a real commit, then rebuild, then commit `web/` in
    ALLIAPP-Current.
  - A fonts outage once came from `.gitignore` dropping `web/*/assets/node_modules`; it is fixed and
    tested. Any new binary asset, the CanvasKit wasm included, must be served and committed.
- **`isAllirun` and `usePreviewData`.**
  - To take a screen live, give `gardenApi` an allirun branch, as `runApi` has. Remove the
    `comingSoon` wrapper only when the adapter is real.
  - In `allirun` mode the mock still runs behind the cover, so the screen "working" proves nothing.
- **The React Compiler lint rules reject:**
  - `setState` synchronously inside an effect. Move it into a callback or `setTimeout`.
  - Reading or writing a ref during render. Update refs in an effect.
  - `Date.now()` in render. Use `useClock`.
  - Shared values written with `.value`. Use `.set()`.
  - Timers whose effect depends on a callback that changes every render; they restart forever.
    Read the callback through a ref.
- **jest:** variables used inside a `jest.mock` factory must be prefixed `mock`.
- **react-native-web styles:** `filter: 'blur(9px)'` as a string, and `outlineWidth: 0` rather than
  `outlineStyle`. React Native 0.86 removed `StyleSheet.absoluteFillObject`.
- **`npx expo install` cannot reach the Expo API from the cloud sandbox.** Pin versions from
  `node_modules/expo/bundledNativeModules.json` with `npm install --save-exact`.
- **The reference server needs Postgres 16.**
  - Start it with `pg_ctlcluster 16 main start`.
  - Create the role: `CREATE ROLE alli LOGIN PASSWORD 'alli' CREATEDB`, then `createdb -O alli alli_test`.
  - Run `DATABASE_URL=postgres://alli:alli@localhost:5432/alli_test TOKEN_SECRET=<the value in
    .github/workflows/ci.yml> npm test --workspace server`.
  - Tests share one database and must run serially.
- **Seeing a Skia scene without a device:** bundle a driver with esbuild, aliasing
  `@shopify/react-native-skia` to `lib/commonjs/headless`, load `canvaskit-wasm` in Node, and call
  `drawOffscreen`. Scene components take plain values, so this works for them.
- **Browser testing on the web build works well with Playwright** (Chromium is preinstalled). For
  step counting, `addInitScript` dispatches synthetic `devicemotion` events (a 2 Hz bounce on 9.81).
  Tapping trees needs no sensors.
- **The cloud sandbox cannot reach allirun.allicoin.io** (the proxy answers 403). Test against a
  local ALLIAPP-Current.

## Where to start

1. **Ask the owner the five questions above.** The answers decide the data model on the live server.
2. **Meanwhile, do the piece that does not depend on them:** make the tree render on the web build.
   - Load CanvasKit in the web entry (`LoadSkiaWeb`, serving `canvaskit.wasm` from the export).
   - Make `TreeStage` and the minigame scenes use real Skia on web instead of the `.web.tsx` text
     fallbacks.
   - Check it in a phone-sized Playwright browser in mock mode (`npm run web`), then in a local
     `scripts/build-web.sh` export served by ALLIAPP-Current.
   - This is the largest technical unknown, and the live Garden is pointless without it.
3. **Then port the reference server's garden** (`server/src/garden/service.ts`, `005_garden.sql`)
   to ALLIAPP-Current. The server handoff describes the shape. Add `allirunGarden` in `allirun.ts`,
   and lift the covers one screen at a time.
