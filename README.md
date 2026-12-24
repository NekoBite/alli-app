# Alli

> **Documentation map.** What the app must do, with numbered requirements and a change process: [`docs/project-spec.md`](docs/project-spec.md) (section 12 says how to keep it current). The owner's guide and the server's commands: ALLIAPP-Current `docs/HANDOVER.md` and its README, "Server commands (SSH cheat sheet)". Developer handoffs: [`docs/handoff/`](docs/handoff/).

[![CI](https://github.com/NekoBite/alli-app/actions/workflows/ci.yml/badge.svg)](https://github.com/NekoBite/alli-app/actions/workflows/ci.yml)

React Native (Expo SDK 57) app for Android and iOS, built to the ALLI App wireframes in
[`design/wireframes/`](design/wireframes/README.md) and drawn in the TrackFit UI kit's design
language in ALLI green, with a light and a dark theme
([`design/trackfit/`](design/trackfit/README.md)). Four features, each with its own referral
program:

1. **ALLI RUN** — a daily quest of 6,000 steps pays **stars**, exchangeable for
   **ALLI** on BNB Smart Chain. The reward scales with the tier of NFT footwear held. Each
   recorded run spends a run credit; credits come from a monthly membership or are bought
   outright.
2. **Garden** — ALLI staking, drawn as an orchard. Five pools, each a tree (Apple for the client's OTC
   stakers, Orange for ALLI RUN members, Mango for investors, the owner's pool as a dividend report,
   and a Cherry bought with USDT). Every ALLI APP sale pays each pool a share straight into stakers'
   USDT wallets; fruit on the tree shows what was paid. A tree is 1,000,000 ALLI; stakes are locked
   for 3 months. Built, and off until staff switch it on: see [`docs/garden-staking-design.md`](docs/garden-staking-design.md)
   section 0 and [`docs/handoff/garden.md`](docs/handoff/garden.md). (The earlier tree-care game is
   described under "The garden" below and is only still used by the Today tab's preview.)
3. **Marketplace** — physical goods paid for in ALLI or USDT.
4. **Wallet** — ALLI / USDT / BNB balances, send and receive, and a Visa card pairing flow.

Plus **Invite & earn**: one referral link and team per feature
([`docs/referral-programs.md`](docs/referral-programs.md)). ALLI RUN pays exactly as the live ALLI APP
back end does: commission on every membership and on extra runs, per generation, credited to the
sponsor's USDT balance at once, nothing for a sponsor whose membership has lapsed (§2a there). Garden
and Market pay with roll-up.

Plus the **USDT balance** from the live back end: a personal BEP-20 deposit address, memberships and
extra runs bought from the balance, withdrawals reviewed by an admin and sent by a payout worker, a
username that doubles as the invite link, and a password for signing in after the first emailed code.
Staff run all of it from the back office the API serves at `/admin/` ([`server/README.md`](server/README.md)). The contracts live in
[`contracts/`](contracts/README.md), the API in [`server/`](server/README.md).

**Specification:** what the app must do in each environment, as numbered requirements, decisions and known
gaps, is in [`docs/project-spec.md`](docs/project-spec.md).

This is a **scaffold**: navigation, state, types, reward math and the service boundaries are real
and tested. Everything that needs a backend, a deployed token or a card issuer runs against
in-memory mocks behind a typed interface, marked with `TODO`. Nothing here moves real money.

## Sign in

A signed-out visitor always starts on the **front page** (`app/welcome.tsx`): the old member page's landing brought into
the app. The two runners either side of the logo (`assets/images/hero/`), "Run The Future. Earn The Glow.", what ALLI
is, how it works, the membership and referral programme with the live price and commission levels
(`GET /api/public/info`), ALLICOIN, questions. Its buttons are **Sign up** (`/sign-in?mode=signup`: email, the
emailed code, then onboarding: wallet, password, username, the AURA RUN question) and **Log in**
(`/sign-in?mode=signin`: email and password, or an emailed code for a forgotten or never-set password). Each screen links to the other, and an invite link `/r/<username>` opens
Create an account with the inviter shown.

`/` itself (`app/index.tsx`) sends a signed-out visitor to the front page and a signed-in member to
Today. It is declared first in the root stack, so it is the route `/` resolves to whichever way
someone arrives. The AURA RUN question is asked once, straight after the sign-up that creates the
account: a member who opens the site already signed in lands on Today, and the question stays
reachable from Account › Old AURA RUN account. Every step of it has **Skip**. Two roads to one session: a six-digit code by email, or a
provider's consent screen for Google, Facebook or X. Both are authorization-code flows with PKCE
(`src/features/auth/oauth.ts`): the phone only ever holds the code, and the server, which holds
the client secret, exchanges it and asks the provider who signed in. No provider token touches the
device. The session token lives in the keychain (`src/features/auth/store.ts`) and the root layout
gates every other route on it. A provider whose client id is not set in `.env` shows a greyed-out
button; in mock mode every road signs in without a backend and any six digits are a valid code.

## Run it

```bash
npm install
npm start          # then press a (Android) / i (iOS), or scan with Expo Go
```

It runs with no backend and no chain: `EXPO_PUBLIC_DATA_SOURCE` defaults to `mock`, and the run
screen synthesises a plausible GPS track and step count so the flow works on a simulator. The
synthesised run plays at 20× so the 6,000-step quest completes in about a minute and a half
instead of half an hour. Set
`EXPO_PUBLIC_MOCK_SENSORS=off` to use the real sensors while the API stays mocked — that is the
combination you want when testing a run on a device.

```bash
npm run typecheck  # tsc --noEmit
npm run lint       # eslint . — add --fix to apply what it can
npm test           # jest — reward, geo and growth math
npm run doctor     # expo-doctor
```

CI runs the first three on every pull request, plus an `expo export` for Android and
iOS — that last one catches what `tsc` cannot: a bad import path, a missing native
module, or anything Hermes refuses to compile. `npm run doctor` is deliberately not
in CI: two of its checks call out to Expo's API and the React Native Directory, and
a remote outage there should not turn the build red.

### Native builds

There is no `ios/` or `android/` directory — they are generated, not committed.

```bash
npx expo prebuild            # generate native projects locally
npx eas build -p android     # or use EAS (run `eas init` first)
```

**The phone app on the live site** is the same code as alliapp.io, built with
`EXPO_PUBLIC_DATA_SOURCE=allirun`. On Android and iPhone it calls `https://alliapp.io`
(`EXPO_PUBLIC_API_URL` overrides it, e.g. for a staging server) and signs in with a bearer token kept in
the keychain instead of the web build's cookie. Google opens the phone's browser and comes back to
`alli://auth` with a one-time code (`src/features/auth/liveGoogle.ts`). It needs ALLIAPP-Current with
migration 019 deployed. No APK has been built or tried on a phone yet: see `docs/handoff/native-apps.md`.

## Layout

```
app/                       expo-router routes (the file tree IS the navigation)
  _layout.tsx              root stack, fonts, theme, toast + polyfills
  index                    `/` — Today for a member, the front page for everyone else
  welcome                  the front page for every signed-out visitor: the landing, Sign up / Log in
  (tabs)/                  Today · ALLI RUN · Garden · Market · Wallet
  onboarding/wallet        1.3 wallet ready — once, after the sign-in that creates the account
  run/active|summary       live run, then the reward breakdown
  run/credits|stars        buy run credits, renew membership, exchange stars
  run/report|history       all-time totals, the week as bars, a month of quest rings; every run
  account/                 account page (from the avatar) and App appearance: System / Light / Dark;
                           balance (USDT: deposit, buy membership / extra runs, withdraw),
                           username, password, set-password (after a code sign-in)
  achievements             referral rank levels 1–10
  garden/stake, unstake/[id], statement, dividends   stake ALLI or buy USDT-tree seeds, take ALLI out,
                           the pick-ups, the owner's dividend report (the Garden; plant, shop and sell/[id] redirect)
  garden/plot/[id], minigame/[game]   the earlier tree-care game (v1; nothing links to them now)
  quests/weekly            the community's weekly quest
  sign-in                  email code or Google / Facebook / X
  market/product/[id], cart, checkout, order/[id]
  wallet/send|receive|card
  referrals/               hub, [program], [program]/tree (list + org chart), share
  r/[code]                 invite deep link — held through sign-in, then attributed
src/
  theme/                   light and dark themes from the TrackFit kit, the theme switch
                           (colors, themed(), useTheme()), spacing, Urbanist type scale
  components/              UI primitives (Screen, ScreenHeader, Button, Card, Icon, Dialog, …)
  assets/icons.generated   the kit's icons as vector paths (tools/wireframes/icons.js)
  config/env.ts            typed EXPO_PUBLIC_* access
  features/
    run/                   geo filtering, step credit, quest rules, shoe tiers,
                           credits, goals, draft, live-session hook, store
    auth/                  session store and the provider sign-in hook
    garden/                seed catalogue, care rules (data), care engine, store
      scene/               one tree on its stage (react-native-skia)
      ui/                  the tree page: meters, tap meter, actions
      minigames/           shell + the games that earn compost and practices
    quests/                the global weekly quest: catalogue, week maths, store, card
    market/                product catalogue, pricing rules, cart, orders
    referrals/             program rules + commission split (shared with the server), store, UI
    wallet/                balances, transfers, card state
    settings/              theme preference and walkthrough flag, kept on the device
  services/
    api/                   typed backend client — each module has a live and a mock impl
    api/payments.ts        payment intents: quote → pay on chain → wait for the server
    chain/                 BSC config, ABIs, EIP-712 types, ChainClient (ethers + mock)
    storage/               AsyncStorage (kv) and Keychain/Keystore (secure)
  utils/                   formatting and time helpers
```

### The garden (earlier tree-care game, v1)

> **Superseded.** The Garden tab is now ALLI staking in five pools (`src/features/garden/orchard/`,
> `src/services/api/orchard.ts`; see [`docs/garden-staking-design.md`](docs/garden-staking-design.md), section 0). What
> follows describes the v1 game, which the Today tab's Garden card still uses.

The v1 Garden tab was a pager: one tree per page, swipe to the next. Each page is a `react-native-skia`
stage (`src/features/garden/scene/`) showing the tree at the growth stage its age says and in the
health its care says. The trees come from `src/features/garden/art/trees.ts`; the season palettes and
small plants were ported from the open-source p5.js
[Garden Project](https://github.com/squigglesdev/Garden-Project) sketch. Under it sit the three
care meters, the tap meter and the actions.

The loop is a Tamagotchi. A tree has **water**, **sun** and **soil**; each is stored as a level and
the moment it was set, and decays linearly from there (`care.ts`). Watering is free, the sun meter
fills when the tree is tapped a hundred times in a day, and soil takes fertiliser. At every local
midnight `settle` judges the tree: every meter above its line pays that day's **stars**, which
appear as sparkles on the canopy for the player to tap. A meter at zero for two days puts the tree
into wilting, five days kills it, and every tree retires after thirty days. A thriving tree also
grants its run bonus to the daily quest.

Seeds play one of two profiles, both driven by the data in `rules.ts`:

- **Simple** (USDT seeds): fixed lines, fertiliser bought with stars.
- **Low-carbon** (ALLI seeds): weather conditions the server issues (heatwave, haze, monsoon,
  drought) move the lines or weaken the sun; practices earned in minigames (mulch, the no-burn
  pledge, cover crop) counter them; compost is gathered in a minigame and matures overnight, while
  synthetic fertiliser is instant, costs ALLI and raises the garden's **carbon score**, which
  multiplies every low-carbon reward down (or up, for a clean farm). Each minigame ends on a lesson.

Three minigames exist, each a pure rules module, a Skia scene drawn from plain values, and a
thin interactive component: **Gather compost** (tap the farm waste, hold to turn the heap),
**Mulch the roots** (drag straw onto the soil ring before the sun is up, during a heatwave or
drought) and **Haze control** (tap embers out and drag residue piles into the bale, during the
burning season). A win grants what the game teaches; nothing else about the round is sent. Stars
are the same stars the run quest pays, and the ledger counts them in **sparkles**, a hundredth of a
star, so a garden day can pay a fraction (migration 003).

### The weekly quest

One quest a week, for the whole community, not per player: a goal the community reaches
together (compost uses, thriving nights, sun meters filled, steps, pledges in the
burning season) or a cap it stays under (synthetic fertiliser). Everyone's contributions are counted
by the server from the actions it already handles, so there is nothing to submit; when the week
closes, Monday 00:00 UTC, every player who did their part is paid the reward in stars, and some
quests also lower the garden's carbon score. A stretch goal pays double, which is what gives the
community something to argue about, and the card's **Share progress** button posts where the
community stands so the week's plan can be made wherever they talk. The catalogue, the week maths
and the reward rules are pure and tested (`src/features/quests/`); the rotation is season-aware.

Everything that decides what a tree is worth or looks like is pure and tested: `care.ts` for the
engine, `scene/stage.ts` for geometry and hit-testing, `scene/visual.ts` for the mapping. The
season follows the calendar month by default; pass `season` to override.

The stage draws on iOS and Android only. On web (`npm run web`) it falls back to a caption, because
Skia on web needs CanvasKit loaded before first render and that is not wired up yet.

Two conventions worth keeping:

- **Screens never import `ethers` or `fetch` directly.** They go through `src/services`, which is
  why every screen renders with no network.
- **Domain math is pure and tested.** `rewards.ts`, `geo.ts`, `steps.ts`, `shoes.ts` and
  `growth.ts` take values and return values — no clock, no storage, no network — so the backend can
  run the identical functions. It does: `server/src/run/service.ts` imports these exact modules.

## Configuration

Copy `.env.example` to `.env`. Everything prefixed `EXPO_PUBLIC_` is **inlined into the app
binary and is public** — no secrets, ever.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | Backend that validates runs and holds the star ledger. With `allirun`: ignored on the web (same origin), defaults to `https://alliapp.io` in the phone app |
| `EXPO_PUBLIC_CHAIN` | `mainnet` (chain 56) or `testnet` (chain 97) |
| `EXPO_PUBLIC_BSC_RPC_URL` | Override the default RPC — use a dedicated node in production |
| `EXPO_PUBLIC_ALLI_ADDRESS` | ALLI BEP-20 address, blank until deployed |
| `EXPO_PUBLIC_DATA_SOURCE` | `mock` (default), `live` (this repo's server) or `allirun` (the live ALLI APP site: its web build, or the phone app talking to it; see below) |
| `EXPO_PUBLIC_MOCK_SENSORS` | `on` (default under `mock`) or `off` — synthesised GPS and steps |
| `EXPO_PUBLIC_DEMO` | `on` puts a "DEMO · sample data" tag on every screen and keeps the demo's browser storage apart |
| `EXPO_BASE_URL` | Path a web build is served under (`/demo` for the demo). Read by `app.config.js` |

## The web app on allirun.allicoin.io

Until the store releases, the live ALLI APP site serves this app to members in the browser. The
same code builds for the web, so a screen added here appears on the site too.
[NekoBite/ALLIAPP-Current](https://github.com/NekoBite/ALLIAPP-Current) builds two web versions
with its `scripts/build-web.sh`, commits them, and serves them:

| Path | Build | Data |
|---|---|---|
| `/` | `EXPO_PUBLIC_DATA_SOURCE=allirun` | The live back end, same origin, its httpOnly session cookie |
| `/demo/` | `EXPO_PUBLIC_DEMO=on EXPO_BASE_URL=/demo` | Sample data, tagged DEMO, for investor pitches |

What the `allirun` source does (`src/services/api/allirun.ts`):

- **Live:** sign-in (emailed code, password, Google through the server's redirect), the
  "wallet is ready" screen (the wallet is made in the browser and only its address is sent), the
  USDT balance, deposits, memberships and extra run cycles bought from it, withdrawals, username,
  password, the ALLI RUN team and its commission, the stars balance, and runs. **Starting a run uses
  one run cycle** (`POST /api/me/runs`, the run id as the idempotency key), before recording begins,
  as the live back end defines it. What the run measured stays in that browser, per account: the
  live back end has nowhere to store it yet, and pays no stars for runs.
- **Inviting:** every member chooses a username after sign-up (`app/onboarding/username.tsx`): it is
  their invite link (`/r/<username>`) and QR code. The share screen (`app/referrals/share.tsx`) has
  the QR, copy, the phone's share sheet, LINE, WhatsApp, Telegram, Facebook, Messenger (phones), X,
  SMS and email, and **Save QR image** (a PNG card with the QR, username and link; on a phone it goes
  to the share sheet). Links never expire. Whoever signs up through one joins directly under that
  member; the sign-in page says "Invited by @username".
- **Old AURA RUN accounts:** the last onboarding step, shown once (also to members already signed in), asks "Were
  you an AURA RUN member?" (`app/onboarding/legacy.tsx`). What moves is the member's **team** (sponsor and downline)
  and **progress** (ALLI and USDT balances, shoe); the **AURA RUN wallet does not move** (its vendor held the keys), so
  the member uses their ALLI APP wallet (`src/features/legacy/WhatMoves.tsx` says so on every screen). An old account
  with the member's own email moves over at a tap; otherwise the member tells the ALLI team what they remember (old email, often made up, old wallet, sponsor,
  phone or LINE) and staff move it after checking. Account → Old AURA RUN account (`app/account/legacy.tsx`) has the
  request and its conversation with staff. API in `src/services/api/legacy.ts`; the server side, the back office and
  the browser-console script that reads the old admin panel (`tools/aura-migration/console-archive.js`) are
  described in ALLIAPP-Current's README, "Old AURA RUN accounts".
- **Run cycle history** (`app/run/cycles.tsx`, from the Run tab's Run balance card): free cycles, runs
  started, and cycles the ALLI APP team added or removed in the back office, with the note they wrote
  for the member (`GET /api/me/run-cycles`; labels in `src/features/run/cycleHistory.ts`, tested).
- **Team tree:** the Downline screen opens on a genealogy chart (`src/features/referrals/ui/GenealogyTree.tsx`,
  layout in `genealogy.ts`, tested): you on top, each member under the one they joined under, by
  username. Search finds a member and opens their branch; Reset goes back. It opens folded to fit the
  screen (a "+N" under a member opens their branch) and zooms. ALLI is not binary: a member can have
  any number of people directly under them.
- **Coming soon:** Market, the weekly quest, the ALLI token wallet, stars exchange, NFT
  shoes, the card and the Market/Card referral programs. The **Garden** is built and off until staff
  switch it on (it shows "Garden is almost ready"). Their designed screens draw from
  sample data behind a blurred, untouchable "Coming soon" cover (`src/components/ComingSoon.tsx`),
  so no sample figure can be read as the member's own. The cover exists only in the `allirun` build.

**Steps in a browser.** A browser cannot reach the phone's step counter, so the web build counts
steps itself from the accelerometer (`devicemotion`): `src/features/run/motionSteps.ts` (pure,
tested) finds the bounce of each step, and `src/features/run/pedometer.web.ts` feeds it and holds a
screen wake lock while counting. It counts walking on the spot or round a room; GPS plays no part.
A lone bump is not a step (a step counts once another follows within 2 s) and nothing faster than
4 steps a second counts. On iPhone, Safari asks for "Motion & Orientation" access when Start run is
tapped; a computer has no motion sensor and the run screen says so. The page must stay open and
the screen on: a browser stops sending motion when the phone locks.

To try the live build locally, run ALLIAPP-Current on port 3000 and open it there after building:

```bash
../ALLIAPP-Current/scripts/build-web.sh .
```

### Server commands

This repository never runs on the live server: the server runs
[NekoBite/ALLIAPP-Current](https://github.com/NekoBite/ALLIAPP-Current), and every command typed there over SSH is in
its README, **Server commands (SSH cheat sheet)**. (`server/` in this repository is a separate back end that the live
site does not use.)

The one step that starts here is putting an app change on the live site. On a development machine, with both
repositories side by side and this one committed:

```bash
cd ../ALLIAPP-Current && scripts/build-web.sh ../alli-app
```

Commit `web/` in ALLIAPP-Current and merge it. Then on the server, from the app folder:

```bash
scripts/deploy.sh
```

## Web navigation: a screen may be the first screen

**What happened (25 Nov 2026).** Every screen draws one shared header, and its arrow called
`router.back()` unconditionally. On a phone there is always a previous screen; on the web there may
not be. A page opened from a bookmark or an emailed link, or refreshed with ⌘R, is the first entry
in expo-router's stack, so `back()` is a silent no-op and the arrow looks dead. It was reported as
"the back arrow does not work on every page" — it worked only where the page had been reached by
pushing from inside the app. The browser history was fine (`history.length` 2–5); the router does
not consult it.

**Fix.** `src/utils/back.ts` exports `goBack(router, fallback = '/(tabs)')`: go back when the router
can, otherwise replace to the tabs root. `ScreenHeader` and every other back action use it, and
`src/utils/back.test.ts` covers the decision (written failing first).

**The rule, for any web app we build:**

1. Never call `router.back()` / `history.back()` directly. Wrap it:
   `canGoBack() ? back() : replace(destination)`.
2. Give the fallback a real destination (the tab root, the list the detail came from), never
   "nothing".
3. Keep the decision in one shared helper and use it at every call site, so screens added later
   cannot forget it.
4. Test navigation from a *fresh load*, not just the in-app flow: open the deep URL directly,
   reload on it, then press Back. Testing only the in-app path hides this bug completely.
5. On the web, assume every screen may be the first screen: direct links, refreshes, PWA launches
   and notification taps all land that way.

The Playwright checks that caught it, and verify the fix: direct load → Back, reload → Back, and
in-app push → Back, in both Chromium and WebKit.

## The economics, in one place

Every tunable number lives in five files: `src/features/run/rewards.ts` (`REWARD_RULES`),
`src/features/run/shoes.ts` (`SHOES`), `src/features/run/credits.ts` (`RUN_CREDIT_RULES`),
`src/features/garden/catalog.ts` (`SEEDS`) and `src/features/garden/rules.ts` (the care loop). The values there are placeholders that make the UI
legible — **they are not a balanced economy.** Before launch they belong on the server so they can
be tuned without an app release. See [docs/architecture.md](docs/architecture.md) §4 for the
emission model and the sinks that have to absorb it.

**One daily quest, paid in stars.** 6,000 steps in a day — accumulated across however
many runs it takes — pays once. Distance is measured, shown in kilometres and used to validate (it
is how the app knows the steps were real, and what the pace and stride checks run on), but it is
the evidence for the steps, never the thing being paid.

| | Placeholder |
|---|---|
| Daily quest | 6,000 steps |
| Quest reward | 1 star × the shoe multiplier, paid once a day |
| Shoe tiers | Leather 1× (free at registration), Silver 3×, Gold 5× |
| Star value | 1 star = 1,000 ALLI |
| Run credit | one per recorded run; 30/month for 25 USDT, extras at the same rate up to 300/month |

So a day is worth 1,000 ALLI on the free tier and 5,000 on Gold, and that is the emission to model.
Two tensions worth naming before these numbers ship: a quest split across three runs costs three
credits while a membership grants thirty a month, and nothing in the app yet sells the Silver and
Gold shoes that multiply the payout.

## What is deliberately not built

These are decisions, not oversights. Each one is a fork in the road that changes the architecture,
and picking wrong costs more than the code saved.

### 1. Key custody — the biggest one

**Decided for USDT (November 2026): custodial, as the live ALLI APP back end runs it.** Members hold a
USDT balance on the server; deposits arrive at per-member addresses derived from an xpub (the seed stays
offline), and withdrawals go out from a payout hot wallet with a small float. The server never holds the
deposit keys. ALLI and the on-device wallet below are still undecided.

`src/features/wallet/types.ts` defines `CustodyModel` with four options and commits to none.
`EthersChainClient.transfer()` throws rather than pretend:

- **`custodial`** — you hold keys. Simplest UX, and you are now holding client assets, with the
  licensing that implies in most jurisdictions.
- **`self`** — key generated on-device, encrypted in Keychain/Keystore. No custody risk for you;
  a lost phone is a lost wallet unless you design recovery.
- **`mpc`** — threshold signing split device/server (Web3Auth, Privy, Turnkey). Usually the right
  answer for a consumer app: social login, no seed phrase, no custody.
- **`walletconnect`** — users bring their own wallet. Zero custody, but rules out the card and
  makes onboarding much harder for non-crypto users.

The read path (`getBalance`, `getBalances`, `estimateTransferFee`) is real and works against any
BSC RPC today. Only signing is stubbed.

### 2. Server-side reward validation

`calculateReward()` runs on the phone so the user sees a number immediately. **That number is a
preview, never a credit.** The backend must re-run the same function on the raw track before ALLI
moves. A value the phone can edit is a value the phone can mint.

Steps are credited as the pedometer reports them, bounded only by cadence (`steps.ts`); GPS plays no
part in judging a run, so people who walk in a small area where GPS cannot follow are not penalised.
That was a deliberate product decision, and it removes the sensor-side check on the pedometer:
nothing here stops a shaken phone or a modified client. Real defence is device attestation (Play
Integrity / App Attest), platform step data, per-account limits, and manual review of outliers; the
once-a-day quest is what caps emission per account. See `docs/architecture.md` §3.

The server already re-runs all of it. A run is uploaded as the pedometer's raw totals (and a GPS track,
if there is one), and **no credited number is accepted from the phone** — distance, moving time, steps, the
day's running total, the shoe multiplier and the stars are all recomputed in
`server/src/run/service.ts`.

### 3. Run credits and membership, server-side — built

Run credits are an append-only ledger (`credit_ledger`), spent inside `submitRun`'s transaction, and
bought — like every purchase — through a server-signed payment intent that `PaymentRouter` settles
on chain (`docs/architecture.md` §5). Shoe upgrades are sold the same way and raise
`users.shoe_tier` when the payment lands; minting the matching `AlliShoes` NFT is a job not yet
written. All of it is off until the router is deployed and configured: purchases answer 503.

### 4. Background recording — built, **unverified on a device**

A run now keeps recording with the screen off. `src/features/run/background.ts` registers an
`expo-task-manager` location task (a foreground service on Android, a background-location task on
iOS), which buffers fixes to storage because the OS can wake it into a process with no React tree.
Coming back to the app drains that buffer, and on iOS also asks `Pedometer.getStepCountAsync` for
the steps the OS counted while the live subscription was dead — then re-credits the whole run with
`creditStepSamples`, the same function the server runs.

**This has not been run on a phone.** The merge and backfill maths are unit-tested and both
platforms bundle, but the parts that only a device exercises — whether iOS wakes the task on a
locked screen, whether Android's foreground service survives Doze, whether the backfill
double-counts against a subscription that resumed — need a real walk with a real pocket. Until
someone does that, treat the background path as plausible rather than proven.

Background permission is requested at the start of a run and refusal is not fatal: the run records
while the screen is on, and the screen says so.

### 5. Card issuing

Alli never issues a card. A licensed issuer or BIN sponsor runs KYC, holds the fiat float and owns
the PAN. This app shows status and sends instructions through the backend, so the issuer's API key
is never in the bundle. `last4` is the most card data this codebase should ever hold; KYC documents
never touch it. `src/services/api/card.ts` is shaped for that split — swap the endpoints for the
chosen partner's.

### 6. Token and contracts — written, not deployed

`contracts/` holds AlliToken, RewardClaim, PaymentRouter, AlliShoes and ReferralPayout with tests
and a deploy script. None is deployed or audited, so `src/services/chain/config.ts` still carries
`placeholder: true` for ALLI and the app shows mock balances until an address is set. Signing in
the app (approve + pay, send) waits on the custody decision above.

### 7. Smaller gaps

- **Maps** — the live run draws the route as a schematic (no map tiles).
- **Card program** — the card referral is a waitlist and the card endpoints have no server side
  until an issuer is chosen.
- **Run drafts** — an in-progress run is written to AsyncStorage every 10 s so it can be picked up
  later. A long track is megabytes of JSON, which AsyncStorage is not built for; move it to SQLite
  before background location ships.
- **QR** — the receive screen has a placeholder square; add `react-native-qrcode-svg`.
- **Light theme** — dark-only. The token shape in `src/theme/colors.ts` takes a second palette.
- **i18n** — strings are inline English. The web properties already ship EN/TH/ZH.