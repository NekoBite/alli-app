# Handoff: the Garden (v2: staking that grows fruit)

_Re-checked 2026-11-29: still accurate (the Garden is still designed, not built; alli-app `main` @ `4f6f03e`: jest 409 passed in 34 suites; ALLIAPP-Current `main` @ `4e29acf`: `npm test` 265 then, 268 now). The next free server migration is **027** (this note's 014 to 016 are taken: see ALLIAPP-Current `docs/garden-design.md`)._

_Verified 2026-11-20:_
- _alli-app `main` @ `31df57f`: typecheck clean, `eslint .` clean, jest 343 passed, CI run 93 green._
- _ALLIAPP-Current `main` @ `a798fb2`: `npm test` 145 passed against MariaDB, CI green._

**Garden status (2 Dec 2026): five staking pools, paid straight to the wallet at every sale; see `docs/garden-staking-design.md` section 0 and ALLIAPP-Current `docs/garden-design.md` section 0. Earlier status (1 Dec 2026): the server side is built (ALLIAPP-Current migration 027) and the member screens are built here (`src/features/garden/orchard/`, `app/(tabs)/garden.tsx`, `app/garden/plant.tsx`, `sell/[id].tsx`, `statement.tsx`, `src/services/api/orchard.ts`). Art is a code placeholder (`GroveScene`); the other daily activities, the Journal and cosmetics are not built; nothing has been tried on a real phone. What follows was written before that and still describes the design.**

**The Garden v2 money and game were designed first, and are not all built.** What exists is the web rendering of the
**old v1 tree scene**, and faster asset delivery on the live site. **Nothing has been tried on a real
phone.**

## Orientation

**Two repos, one product:**
- **ALLIAPP-Current** is production: Fastify + MariaDB at allirun.allicoin.io.
- **alli-app** is the Expo app. Its web build is committed into `ALLIAPP-Current/web/` and served at
  `/`, with a sample-data copy at `/demo/`.
- **The owner's rule:** anything in the app is also on the web. The web goes first, because the store
  release waits on DUNS (mid-December).

**The feature:** the Garden is ALLI's staking product, drawn as an orchard.
- A **Mango** costs 1,000,000 ALLI per seed. Staff plant it for OTC investors.
- A **Cherry** costs 100 USDT. Members plant it themselves.
- Each ALLI APP sale sends a staff-set share of its profit (after referral commission) to tree owners
  **at that moment**.
- It shows as **fruit with a hidden amount**. Picking a fruit reveals the amount and credits it in USDT.
- **After a 6-month lock**, a tree is sold back for the ALLI fixed on its planting day.

**The full design. Read these first:**
- **`alli-app/docs/garden-staking-design.md`:** the product, including every owner decision in its
  section 15.
- **`ALLIAPP-Current/docs/garden-design.md`:** the server, the API, migrations, the back office and
  tests, plus the web results.
- **`ALLIAPP-Current/docs/handoff/live-site.md`:** server conventions and how to run it.

**On the live site today:**
- The Garden tab is behind "Coming soon", and downloads no CanvasKit there.
- `/demo/garden` shows the v1 Skia tree.
- ALLIAPP-Current #29 (the tree on the web) was deployed. #30 (compression) is merged, but its
  deployment was not confirmed.

```bash
npm run web          # mock mode, in alli-app. The dev error overlay blocks clicks; use an export to test
```

## The map

**Design**
- **`docs/garden-staking-design.md`:** the product spec. It supersedes the v1 game economy everywhere.

**Web rendering** (alli-app, `src/features/garden/scene/`)
- **`TreeStage.web.tsx`:**
  - Loads CanvasKit, then the scene as its own chunk.
  - Behind a Coming-soon cover it draws only the sky.
- **`skiaWeb.tsx`:**
  - A reusable gate: CanvasKit loads from a Metro asset, with an error boundary.
  - Use it for the minigame scenes too.
- **`TreeStageCanvas.tsx`:** the v1 Skia scene, used by native and web alike.
- **`TreeStageFallback.tsx`:** the words shown when CanvasKit can't load.
- **`tapPoint.ts`:** the tap position on web (react-native-web passes no `locationX`).
- **`src/components/ComingSoon.tsx`:** `useInPreview()` is true inside a cover. Expensive things check it.
- **`metro.config.js`:** adds `.wasm` as an asset, so the export puts CanvasKit under `assets/`.

**Delivery** (ALLIAPP-Current)
- **`scripts/precompress.mjs`:** writes `.br` and `.gz` copies of scripts, wasm and fonts.
- **`scripts/build-web.sh`:** runs the export, then `precompress.mjs`.
- **`src/app.js`:** the static routes, with `preCompressed: true`. `/assets/` and `/_expo/` are immutable
  for 365 days.
- **`test/web.test.js`:** encoding negotiation, plus "every script, wasm and font has its `.br`/`.gz`
  committed".

**v1 code still in alli-app, due to be replaced** (the design's section 2 says what survives)
- **`src/features/garden/care.ts`, `rules.ts`, `catalog.ts`:** the meter, death and star economy. It is
  retired as a reward engine.
- **`minigames/*Logic.ts`:** reused as daily activities.
- **`src/features/quests/`:** reused for the community goal.
- **`src/services/api/garden.ts`:** the `GardenApi`, plus `mock` and `live`. **v2 needs a new interface.**
- **`server/`:** the Postgres reference server. Its garden routes are obsolete.
- **`src/services/api/allirun.ts`:** where `allirunGarden` will go. Model it on `allirunRun`.

## Invariants

- **Money and play never touch.**
  - No activity, streak or cosmetic writes a balance, a share or a fruit.
  - **Picking is a money action**: it moves owned money and never changes how much is owned.
  - Break this, and a cheated minigame prints USDT.
- **Unpicked amounts never leave the server.** The API sends fruit counts only. Send an amount, and the
  "hidden until picked" design can be read from the network tab.
- **Rain is booked inside the Run purchase's transaction.** One accumulator update and one inflow row per
  pool; nothing written per tree. Book it outside, and a failed purchase pays tree owners, or a
  successful one pays them twice.
- **A grove's sell-back ALLI is fixed when it is planted.** Store `alli_returned_on_sale`; never read
  today's `alliPriceUsdt` at sale time. Owner's decision: principal back at the purchase-day price.
- **Prices and payout ratio are versioned settings.** Every grove and inflow records the version it used.
  A later change must never rewrite what was planted or earned.
- **Server conventions** (`live-site.md`) apply unchanged:
  - USDT moves only through `ledger.post`.
  - ALLI moves only with an `alli_entries` row.
  - Lock the member's row, then the pool.
  - Use an `Idempotency-Key` on every money route.
  - A new setting needs both `SETTING_DEFAULTS` and `validateSettings`, or the back office silently drops
    it.
- **Never load CanvasKit behind a cover.** Check `useInPreview()`. Without it, every member who opens the
  Garden tab pays 8 MB (2.5 MB compressed) for a blurred picture.
- **The wasm must be a Metro asset, not a file in `public/`.** The live server only serves `/_expo/`,
  `/assets/` and `/demo/`. A file at the export root 404s in production while working in `npm run web`.
- **Build `web/` only with `scripts/build-web.sh`.** A bare `expo export` has no `.br`/`.gz`, and
  `test/web.test.js` fails on purpose.

## Decisions already made

The owner decided these on 19–20 Nov. Details are in the design's section 15.
- **Prices:** Mango 1,000,000 ALLI per seed, Cherry 100 USDT per seed (owner, 30 Nov). Staff can change them; a change affects new trees
  only.
- **Shares are weighted by what each tree cost.**
- **Cherry is self-serve at launch.** Mango is staff-planted, with maker-checker approval (recommended,
  not yet confirmed).
- **Fruit:** paid in USDT. No minimum value and no other condition. Hidden until picked. Never expires.
- **Selling back:** no exit before the 6-month lock (a staff setting). After it, the tree is sold back
  for its ALLI fixed at planting, into `alli_balance`.
- **The payout ratio:** a garden share of 0–100% of Run profit, plus a Mango/Cherry split. Staff can
  adjust both freely. Rain for a pool with no trees stays with the platform.
- **Growth:** a seed grows into a tree when its owner completes their first daily activity. It is visual
  only, and a seed earns from day one. **Morning dew therefore ships at launch.**
- **Commission:** plantings pay a Garden referral commission, a program separate from Run and the Card.
  Staff set the generations and rates freely, and the total is never more than the tree price.

**Technical choices** (made by this session; the reasoning is in the design docs):
- **The accumulator pattern**, the one staking contracts use, rather than per-tree writes or a nightly
  job. As a result, no worker is needed.
- **Two pools**, so the ALLI price never moves anyone's share.
- **Groves:** one record per planting of N trees. An investor can hold 100 Mangos.
- **Skia renders the web tree today. Rive is the recommended long-term runtime** (art direction 1,
  "cozy diorama"): its wasm is 0.37 MB compressed, against CanvasKit's 3.2 MB. That is not decided;
  the owner chooses once an artist's first `.riv` file exists.
- **Compression happens at build time** (`preCompressed`), not per request. The server stays idle-cheap.

## Deliberately not built

- **All of Garden v2.**
  - ALLIAPP-Current: migrations 014–016, `gardenPool.js`, `garden.js`, routes, the back-office Garden
    page, `gardenCommission`.
  - alli-app: the v2 `GardenApi`, the screens and the adapter.
  - The design docs list them file by file.
- **Rive, the commissioned art, and the still-image fallback.** Today a browser without CanvasKit gets
  words.
- **Minigame scenes on the web.** They still show `*.web.tsx` text fallbacks. `skiaWeb.tsx` is ready
  for them.
- **The Coming-soon copy is out of date.** `app/(tabs)/garden.tsx` still describes "water, sun and soil…
  stars every night" on the live site. It was left because it is member-facing text the owner should
  word.
- **`/demo/` assets aren't cached long-term.** Only the member site's `/_expo/` and `/assets/` are
  immutable. Demo repeat visits revalidate (304s).
- **A yield cap or reservoir.** The owner is undecided; the plan is to launch without one.

## Open questions (ask the owner; the client for the first)

1. **Client:** the starting payout ratio (garden share, and the Mango/Cherry split), or one shared pool?
2. **Commission:** do OTC Mangos pay it, and is a Mango's commission paid in ALLI? Who qualifies? Does the
   Garden get its own invite links and team tree, or use the ALLI RUN sponsor?
3. **Limits and custody:** a maximum number of trees per member, and where the OTC ALLI is held (who
   reconciles it).
4. **Legal and art:** the legal review (an investment-like product with multi-level commission), and the
   art direction and budget.

## Traps

- **Driving the mock app in Playwright:**
  - The welcome screen has **Skip**.
  - The email field's placeholder is `you@example.com`, and the button is **Send me a code**.
  - The code is typed on an **on-screen keypad**: click the digits; `keyboard.type` does nothing.
    Any 6 digits work in mock mode.
  - Then come **Later** (password), and **Let's go** with a curly apostrophe (wallet).
  - A full page reload drops the mock session, so navigate by clicking the tab.
  - The working scripts were in the previous session's scratchpad, which is gone. They are short to
    rewrite.
- **Use an export, not the dev server, to test the web.** `npm run web`'s error overlay intercepts
  clicks.
  - Build with `ALLOW_DIRTY=1 scripts/build-web.sh ../alli-app` from ALLIAPP-Current.
  - Run its server and open `/demo/`.
  - Then `git restore web && git clean -fd web`, because a dirty build must never be committed.
- **Pixel-checking the Skia canvas reads blank**, because it is WebGL without `preserveDrawingBuffer`.
  Compare screenshots of the canvas box instead.
- **Taps:** use `page.touchscreen.tap` for phones. The pager only swipes with touch events (CDP
  `Input.dispatchTouchEvent`), not mouse drags.
- **Playwright cannot turn compression off.** Chromium ignores an `accept-encoding` override, so a
  "without compression" timing has to be calculated from file sizes.
- **A fresh cloud sandbox has no MariaDB.**
  - Install it: `apt-get install -y mariadb-server`.
  - Start it: `mysqld_safe --user=mysql &`.
  - Create the `allirun` user and grant it everything.
  - Then `DB_PASSWORD=<it> npm test`.
- **A local `.env` copied from `.env.example` sets `ADMIN_HOST`.** That makes 51 server tests fail with
  404s. Move it aside to run the tests.
- **`build-web.sh` refuses a dirty alli-app tree.**
  - To build from `main` while you have uncommitted docs: `git stash`, build, `git stash pop`.
  - Remember to pop the stash in **both** repos; one was forgotten once.
  - The build now takes about 2.5 minutes, of which Brotli is about 1.5.
- **Carried over:**
  - React Compiler lint rules: no `setState` in effects, no ref reads in render, `useClock` not
    `Date.now()`, `.set()` for shared values.
  - jest `mock`-prefixed variables.
  - `npx expo install` can't reach Expo from the sandbox: pin versions from
    `node_modules/expo/bundledNativeModules.json`.
- **The sandbox cannot reach allirun.allicoin.io.** Everything was verified locally; the owner deploys
  and reports back.

## Where to start

**Build the money core in ALLIAPP-Current, behind `gardenEnabled: false`.** None of the open questions
blocks it:
1. Migration `014_garden.sql`.
2. `gardenPool.addRain` wired into `purchase.js`.
3. The test that a Run sale's rain is booked in its transaction and conserved
   (`rain = picked + unpicked + dust`).
4. Then `plantCherries`, `pick` and `sellBack`, with race and idempotency tests modelled on
   `test/runs.test.js`.

The settings default to 0, so the payout-ratio question only matters at switch-on.

Leave `gardenCommission`'s OTC, currency and team-tree rules until question 2 is answered. The levels
and the validation shape are already decided.
