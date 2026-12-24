# Handoff: the Garden (ALLI staking in five pools)

_Verified 2026-12-02: alli-app `main` @ `2b766c6` (the merge of #81): typecheck and `eslint .` clean (4 old warnings),
jest 434 passed in 37 suites, CI green. ALLIAPP-Current `main` @ `d3c3b0e` (the merge of #95): `npm test` 296 passed against
MariaDB 10.11, CI green, `npm run docs:check` clean. Both repos' Garden pull requests are merged (alli-app #78 to #81,
ALLIAPP-Current #91 to #95), and `web/` was rebuilt from alli-app `df30445` (#94)._

**The Garden is built end to end and not yet live.** The server ships it **switched off** (`gardenEnabled: false`), so
the Garden tab shows "Garden is almost ready" until staff switch it on. The owner still has to **deploy** ALLIAPP-Current
(migrations 027 to 030) and then follow the switch-on order in ALLIAPP-Current `docs/HANDOVER.md`, section 6A. **Nothing
has been tried on a real phone**, and the art is a code placeholder.

## Orientation

**Two repos, one product:**
- **ALLIAPP-Current** is production: Fastify + MariaDB. It owns everything with money in it: pools, stakes, the payment
  at each sale, whitelists, unstaking, the reports.
- **alli-app** is the Expo app. Its web build is committed into `ALLIAPP-Current/web/` and served at `/`, with a
  sample-data copy at `/demo/`. **After any alli-app change, rebuild `web/`** (see Traps) or the live site keeps the old app.
- **The owner's rule:** anything in the app is also on the web. The web goes first, because the store release waits on
  DUNS.

**The feature** (the client's staking sheet, "ALLI Garden Staking Model"):
- **Five pools, each a tree.** A tree is one seed of the pool: **1,000,000 ALLI** (the USDT tree 100 USDT); a pool holds
  1,000 trees. Staff choose per pool whether trees are sold for ALLI or USDT (`currency`); the table is the start.

  | Pool | Key | Tree | Who stakes themselves | Share of each sale |
  |---|---|---|---|---|
  | 1 OTC stakers | `members` | 🍎 Apple | members on the pool's **whitelist** | 4 % |
  | 2 ALLI RUN members | `public` | 🍊 Orange | members with an **active membership** | 4 % |
  | 3 Investors | `investors` | 🥭 Mango | nobody: staff give trees | 4 % |
  | 4 Owner | `owner` | 🍍 Diamond | nobody: staff give trees. **No tree**: a dividend report | 12 % |
  | 5 USDT tree | `usdt` | 🍒 Cherry | anyone, paying USDT; **off** until staff open it | 0 % |
- **Every sale pays the pools straight into stakers' USDT wallets**, at that moment, in the sale's own transaction. A
  staker's share is their trees ÷ the pool's 1,000; the unstaked part stays with the platform. Buyback (20 %) and team (6 %)
  are only recorded.
- **Fruit** is what a staker was paid since their last pick-up. Picking it up shows a popup with the amount and moves no
  money. **Collect all** picks up every planting at once for an admin-set ALLI fee; one planting at a time is free.
- **Locked for 3 months**, then any number of trees can be taken out as ALLI. Staff can **give trees** in any pool
  (whitelisted or not), with an admin-set ALLI amount for OTC deals, approved by a second staff member.

**Read these first:**
- **`docs/garden-staking-design.md`** (this repo), section 0: the product as built.
- **ALLIAPP-Current `docs/garden-design.md`**, section 0: the server as built (section 3 there is superseded).
- **ALLIAPP-Current `docs/project-spec.md`**, section 4.12 (GAR-1 to GAR-17) and decisions DEC-13 to DEC-18.
- **ALLIAPP-Current `docs/handoff/live-site.md`**: server conventions; **`docs/HANDOVER.md`**: how the owner runs it.

```bash
npm run web          # mock mode (the demo's sample orchard). The dev error overlay blocks clicks; use an export to test
```

## The map

**The app** (alli-app)
- **`app/(tabs)/garden.tsx`:** the Garden tab: one page per tree (swipe), the invite banner and the pick-up popup. It
  hands every page the portfolio card to show under its tree (picked up so far, **Collect all fruit**, ALLI staked, what one
  membership sale pays the member) and an "Owner dividends" card for whoever holds the owner's pool. It shows "Garden is almost ready" when the server has the Garden off and the member
  holds nothing.
- **`app/garden/stake.tsx`:** stake ALLI (pools 1 and 2) or buy USDT-tree seeds: a stepper by balance and room, the share
  after, what one sale pays, the lock, a confirm sheet. **`app/garden/unstake/[id].tsx`:** take any number of trees out of
  a stake after its lock, with a receipt. **`app/garden/statement.tsx`:** every pick-up, with a CSV on the web.
  **`app/garden/dividends.tsx`:** the owner's dividend report (today, 7 and 30 days, all time, 14 days as bars, latest
  payments, holdings).
- **`app/garden/plant.tsx`, `shop.tsx`, `sell/[id].tsx`** are redirects (to stake, to stake and to unstake) for old links.
- **`src/features/garden/orchard/`:** `types.ts`, `rules.ts` (the trees and icons, `TREE_POOLS` (everything but the owner's),
  `stakeBlock` (why a member cannot stake), `stakeQuote`, `collectAllLabel`, lock and share maths), `store.ts` (zustand; keys
  for stake and unstake survive until the server answers), `ui/PoolPage.tsx` (a tree's page and its stakes),
  `ui/GroveScene.tsx` (the animated tree in its landscape: SVG, no Skia, so nothing downloads CanvasKit), `flight.ts` and
  `ui/FruitFlight.tsx` (picked fruit flying into the total before the popup).
- **`src/features/garden/art/`:** `trees.ts` (every tree, fruit and young plant, drawn in code), `orchard.ts` (the landscape by
  the member's clock, and what each seasonal theme hangs on the trees), `TreeArt.tsx` (draws them as SVG). The v1 stage
  (`scene/sprites.tsx`) draws the same trees in Skia.
- **`src/services/api/orchard.ts`:** `OrchardApi`, the **live adapter** (`/api/me/garden/*`, chosen when
  `EXPO_PUBLIC_DATA_SOURCE=allirun`) and the **mock** for the demo (a sample orchard with a collect-all fee of 10 ALLI).
  `orchard.test.ts` covers both.
- Pool names in the API are keys (`members` is pool 1, `public` pool 2); the app maps them to trees in `rules.ts`.

**The server** (ALLIAPP-Current): migrations 027 to 030; `src/services/gardenPool.js` (`payStakers`, `lockPools`),
`garden.js`, `reports.js`; routes in `me.js` and `admin.js`; the back-office pages `pageGarden` (settings),
`pageGardenTrees`, `pageGardenWhitelist`, `pageGardenReport`. See that repo's `docs/handoff/live-site.md`, "Where the Garden is".

**v1 code still in alli-app** (the earlier tree-care game; the v2 design replaced its economy)
- **`src/features/garden/care.ts`, `rules.ts`, `catalog.ts`, `store.ts`, `ui/TreePage.tsx`, `scene/`, `minigames/`** and
  `src/services/api/garden.ts` (`gardenApi`): still in the code and passing their tests. The **Today tab's Garden card**
  (`app/(tabs)/index.tsx`) still uses them, behind a Coming-soon cover on the live site. `app/garden/plot/[id].tsx` and
  `minigame/[game].tsx` are v1 routes nothing links to now.
- **`minigames/*Logic.ts`** are to be reused as daily activities; **`src/features/quests/`** for the community goal.
- **`server/`:** the Postgres reference server. Its garden routes are obsolete.

## Invariants

- **Money and play never touch.** The morning dew (the one activity at launch) and any later activity, streak or cosmetic
  must not write a balance, a share or a stake. Break this and a cheated minigame prints USDT.
- **Stakers are paid in the sale's transaction.** Never book a Garden payment outside the purchase's transaction: a failed
  sale would pay stakers, or a successful one twice. `payStakers` runs in `purchase.js` after the commission.
- **Lock order: pools, then members, then balances** (`lockPools`). A sale locks every pool and every staker before its
  buyer; staking and unstaking lock the pool before the member. The race test catches a break.
- **Picking up moves no money.** The money is already in the wallet. The view returns fruit counts, never an amount before
  it is picked up.
- **A stake's ALLI is fixed when it is staked or approved** (`alli_returned_on_sale`); unstaking never reads today's ALLI
  price. For a given OTC tree it is the amount the admin set.
- **Every pool's money is conserved:** `paid_total + kept_total = rain_total`, and a member's balance equals their ledger
  sum. `test/garden.test.js` checks both after every scenario.
- **Server conventions** (`live-site.md`) apply unchanged: USDT through the ledger, ALLI only with an `alli_entries` row,
  an `Idempotency-Key` on every money route, and a new setting needs both `SETTING_DEFAULTS` and `validateSettings`.
- **The web build:** rebuild `web/` only with `scripts/build-web.sh` (ALLIAPP-Current); a bare `expo export` has no
  `.br`/`.gz` and `test/web.test.js` fails on purpose. It refuses a dirty alli-app tree.
- **Never load CanvasKit behind a cover.** The old v1 scene (`scene/`) still needs it; check `useInPreview()`. The new
  `GroveScene` uses no Skia.

## Decisions already made

The owner and client decided these between 19 Nov and 2 Dec (the reasoning is in the design docs and the ALLIAPP-Current
spec, DEC-13 to DEC-18):
- **A tree is 1,000,000 ALLI** (the USDT tree 100 USDT); a pool is 1,000 trees; staff can change both, affecting new trees only.
- **Five pools by percentage of each sale** (4, 4, 4, 12, 0), paid **straight to the wallet**; the unstaked part stays with
  the platform; buyback 20 % and team 6 % recorded. The fifth tree, paid in USDT, can be switched on and off.
- **Pool 1 is for the client's OTC stakers (whitelist). Pool 2 is public but needs an active ALLI RUN membership.**
  Each is a per-pool setting (`memberStaking`, `whitelistOnly`, `requireMembership`), so a whitelist can go on any pool.
- **Staff give trees** in any pool, whitelisted or not, nothing taken from the member, second approval, an optional
  admin-set ALLI amount for the OTC deal.
- **The owner's pool is a dividend**, not a tree: no fruit, no pick-up, its own report.
- **Many plantings, of one kind or several**, each with its own lock. **Collect all** costs an admin-set ALLI fee; one
  planting alone is free.
- **A 3-month lock**, a staff setting; unstaking takes any number of trees; a full pool takes no more until room opens.
- **Trees named Apple, Orange, Mango, Diamond, Cherry.** Earlier names (Coconut, Banana) were dropped.
- **Skia renders the old v1 scene; the placeholder scene needs no runtime.** Rive is still the recommended long-term
  runtime for the commissioned art (its wasm is 0.37 MB compressed against CanvasKit's 3.2 MB); not decided.

## Deliberately not built

- **The other daily activities, the Garden Journal, cosmetics and friend visits.** Only the morning dew exists. The v1
  minigame logic is there to reuse.
- **The commissioned art, Rive, and the still-image fallback.** Today the scene is a placeholder and a browser without
  CanvasKit is not affected (it uses none).
- **The Today tab's Garden card** is still the v1 preview.
- **Executing the buyback** (it is only recorded), **sending staked ALLI on chain**, a yield cap or reservoir.
- **The old routes' removal:** `plot/[id]`, `minigame/[game]` and the v1 store, scene and economy can be deleted once the
  Today tab card is replaced.
- **`/demo/` assets aren't cached long-term.** Repeat visits revalidate (304s).

## Open questions (ask the owner; the client for the first)

These are OPEN-10 to OPEN-14 in the ALLIAPP-Current spec.
1. **Switch-on:** confirm the starting split and prices, then switch on (HANDOVER 6A).
2. **OTC custody:** where the staked ALLI for OTC trees is held and who reconciles it; the Finance report counts only the
   hot wallet, the treasury and unswept deposits.
3. **Garden commission levels** (none set): who earns, how deep, and whether it applies to staff-given trees (ALLI).
4. **Legal review** of an OTC token sale plus a staking product paid from other members' purchases.
5. **Who counts as a "current member"** for pool 1 (it is whitelist only now), and the art direction and budget.

## Traps

- **Driving the mock app in Playwright:**
  - The mock app starts signed out and sends you to `/welcome`. Go to `/sign-in`, type an email and a password (any),
    then **Log in**; a first sign-in lands on `/onboarding/legacy` (skip it), then open `/garden` by URL.
  - A full page reload drops the mock session, so navigate by clicking, or sign in again after `goto`.
  - Use an export, not the dev server, to test the web: `npm run web`'s error overlay intercepts clicks.
    `CI=1 npx expo export --platform web --output-dir <dir>` and serve it with a tiny static server that falls back to
    `index.html`.
- **To test the real server with the real web app:** build `web/` with `ALLOW_DIRTY=1 scripts/build-web.sh ../alli-app` from
  ALLIAPP-Current, run a test server (`test/helpers.js` `setup()` + `app.listen`), sign in through the real email-code
  flow, and set the session cookie in the browser. Then `git restore web && git clean -fd web`: a dirty build must never be committed.
- **`web/` is committed build output.** It was rebuilt from `df30445` (#94). Any later alli-app change needs
  `scripts/build-web.sh ../alli-app` and a commit of `web/`; the build takes about 2.5 minutes.
- **A fresh cloud sandbox has no MariaDB.** `apt-get update && apt-get install -y mariadb-server`, start it with
  `mariadbd-safe --user=mysql &` (create `/run/mysqld` owned by `mysql` first), create the `allirun` user with all rights, then
  `DB_HOST=127.0.0.1 DB_PASSWORD=<it> npm test`. After a sandbox restart the database is down: every DB test fails at once
  (`ECONNREFUSED`); start it again.
- **A local `.env` copied from `.env.example` sets `ADMIN_HOST`.** That makes many server tests fail with 404s. Move it
  aside to run the tests.
- **Jest `jest.mock()` factories** may only use variables prefixed `mock`, and parameter-property classes
  (`constructor(readonly x)`) cannot be written inside one: use `jest.requireActual`.
- **The pick-up popup and the money are separate.** The app's `pickUp()` refreshes the orchard afterwards, and the server
  already paid the wallet at the sale; a test that expects the balance to move on pick-up is wrong.
- **Carried over:**
  - React Compiler lint rules: no `setState` in effects, no `Date.now()` in render (use `useState(() => Date.now())`), no
    ref reads in render.
  - `npx expo install` can't reach Expo from the sandbox: pin versions from `node_modules/expo/bundledNativeModules.json`.
- **The sandbox cannot reach alliapp.io.** Everything was verified locally; the owner deploys and reports back.

## Where to start

1. **Owner:** deploy ALLIAPP-Current, then switch the Garden on in the order in `docs/HANDOVER.md` 6A (whitelist, give the
   OTC trees, set the split and fee, dry run, switch on).
2. **Try it on a real phone and a real browser** once it is on: staking, a sale paying the staker, the pick-up popup,
   collect all, unstaking after the lock (set `gardenLockMonths` low on a test deployment, or give a tree with a short
   `lockUntil`).
3. **Phase 2:** the other daily activities (reuse `minigames/*Logic.ts`), the Journal, cosmetics, the commissioned art, and
   replacing the Today tab's Garden card; then delete the v1 code listed above.
