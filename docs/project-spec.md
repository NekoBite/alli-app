# ALLI app: project specification

| | |
|---|---|
| Repository | NekoBite/alli-app (this repo): the client app for Android, iPhone and the web, plus a reference server and contracts |
| Companion | [NekoBite/ALLIAPP-Current `docs/project-spec.md`](https://github.com/NekoBite/ALLIAPP-Current/blob/main/docs/project-spec.md): the production back end the live site runs on |
| Version | 1.2, updated 2 December 2026 against `main` at the merge of PR #81 (1.0: 24 November, PR #63; 1.1: 29 November, PR #74) |
| Status | The **web build is live** at alliapp.io. The phone apps are not in the stores and no APK has been tried on a device. The **Garden** (ALLI staking in five pools) is built here and in ALLIAPP-Current, and ships **off** until staff switch it on. Market, quests, NFT shoes and the card are designed but **not live** |

This document says what the app must do, per environment, in numbered requirements that can be tested. The
[README](../README.md) explains how to run and build it; [`architecture.md`](architecture.md) covers the trust boundary,
reward pipeline, anti-cheat and token economics; [`referral-programs.md`](referral-programs.md) covers referral
programmes. Where they differ, fix whichever is wrong and add a line to the change log (section 11).

**Which back end is authoritative?** For the live site, **ALLIAPP-Current**. This repo's `server/` is a reference
implementation with its own run model (a daily 6,000-step quest). Where the two differ, the live site follows
ALLIAPP-Current, and the app's placeholder numbers are not the live economy (section 6).

---

## 1. Product

ALLI is a walking game paid in ALLICOIN on BNB Smart Chain. The app has five tabs:

| Tab | Purpose | Live on alliapp.io |
|---|---|---|
| **Today** | Greeting, the "Buy Run Membership" call to action, invite banner, step dial (in a seasonal theme it stands in the theme's animated picture, with the greeting and message) | Yes |
| **Run** | Record a run, see rewards, history and reports, buy run credits, exchange stars | Yes |
| **Garden** | Staking trees that grow fruit (design only) | No: "Coming soon" |
| **Market** | Physical goods for ALLI or USDT | No: "Coming soon" |
| **Wallet** | USDT balance, ALLI balance, deposit, withdraw, buy membership | Yes, in the custodial form (WAL-L1 to WAL-L6) |

Around the tabs: sign-in and onboarding, account (balance, username, password, appearance, old AURA RUN account),
invite and team (`/referrals`), notifications, achievements (referral ranks 1 to 10).

**Referral programmes are separate** per feature (ALLI RUN, Garden, Market, Card): each has its own link, its own
sponsor tree and its own rates. Only ALLI RUN is live.

---

## 2. Targets and stack

| | |
|---|---|
| Platforms | Android, iOS and web, from one codebase |
| Framework | Expo SDK 57, React Native 0.86, React 19, expo-router (the file tree is the navigation) |
| Language | TypeScript 5.9 (strict), pure-function domain modules |
| Chain library | ethers 6.17 (reads work everywhere; signing is stubbed, WAL-N2) |
| Garden scene | react-native-skia (iOS and Android; the web shows a caption) |
| Tests | Jest with `jest-expo` (`npm test`): 387 tests in 32 suites at this version |
| CI | GitHub Actions: Typecheck and test, Lint, Bundle for web, Android and iOS, Server, Contracts, Migration tools |
| Native projects | Generated, never committed (`npx expo prebuild` or EAS) |

---

## 3. Environments

One build setting, `EXPO_PUBLIC_DATA_SOURCE`, decides what the app talks to.

| Value | Talks to | Used for |
|---|---|---|
| `mock` (default) | In-memory mocks behind typed interfaces | Development, simulators, `/demo/` |
| `live` | This repo's `server/` (Fastify and Postgres) | Reference back end |
| `allirun` | The live ALLI APP back end (ALLIAPP-Current) | **alliapp.io** web build and the phone app against it |

- **ENV-1** Screens never import `ethers` or `fetch` directly. They go through `src/services`, so every screen renders
  with no network. Each API module has a live and a mock implementation.
- **ENV-2** Every `EXPO_PUBLIC_*` variable is inlined into the binary and is public. No secrets, ever.
- **ENV-3** On the web with `allirun`, the app calls its own origin and relies on the httpOnly session cookie. On a phone
  it calls `https://alliapp.io` (override with `EXPO_PUBLIC_API_URL`) and keeps a bearer token in the keychain
  (`src/services/storage/secure.ts`).
- **ENV-4** `EXPO_PUBLIC_DEMO=on` tags every screen "DEMO · sample data" and keeps the demo's browser storage apart. The
  demo is served at `/demo/` with `EXPO_BASE_URL=/demo`.
- **ENV-5** Two builds ship to the live site, made by ALLIAPP-Current's `scripts/build-web.sh`:
  `allirun` at `/` and the demo at `/demo/`. The build refuses an app checkout with uncommitted changes, and the output
  names the commit it came from.

Other variables: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_CHAIN` (`mainnet` 56 or `testnet` 97),
`EXPO_PUBLIC_BSC_RPC_URL`, `EXPO_PUBLIC_ALLI_ADDRESS`, `EXPO_PUBLIC_MOCK_SENSORS`.

---

## 4. Functional requirements

### 4.1 Sign-in and onboarding

- **ONB-1** A signed-out visitor always starts on the **front page** (`app/welcome.tsx`): the landing, "Get started" and
  "Sign in". On the live site the landing reads the live price, commission levels and run cycles from the server.
- **ONB-2** One email field decides the path: a member with a password sees the password screen; everyone else is
  e-mailed a 6-digit code (six boxes, paste fills all six, a resend countdown). Google sign-in is available.
- **ONB-3** After a code sign-in the member may set a password (skippable, offered again at the next code sign-in), then
  chooses a **username**, which is their invite link. Then, once, "Were you an AURA RUN member?".
- **ONB-4** An invite link `/r/<code>` is held through sign-in and attributed when the account is created. A later link
  never moves a member to another sponsor.
- **ONB-7** Google refuses to sign anyone in inside another app's browser. On the live site a signed-out visitor in LINE is
  moved to the phone's own browser on the address they opened, invite included. In Facebook, Messenger, Instagram and X the
  sign-in screen shows, instead of Google, how to open the page in Chrome or Safari: a button on Android, a link to copy
  everywhere. Email sign-in works in all of them (`src/features/auth/inAppBrowser.ts`).
- **ONB-6** Passwords are checked in the app before they are sent (8 to 128 characters, a letter and a number, not a common
  or repeated one); the server applies the same rules and locks password sign-in for 15 minutes after five wrong tries (the
  emailed code still works). ALLIAPP-Current `AUTH-7` to `AUTH-9`.
- **ONB-7** The "Were you an AURA RUN member?" question is asked **once**; **Skip** closes it for good, and the member can
  still move the old account later from Account.
- **ONB-8** Which front page a visitor sees is decided by whether there is a session (`app/index.tsx`): signed out goes to
  the front page, signed in goes to Today. No screen may assume it was reached by tapping through from another.
- **ONB-9** Straight after the sign-in, a member is sent to the next pending step, in this order: choose a password, choose
  a username, the old-account question, then Today (`nextOnboardingRoute()`, used by `app/_layout.tsx` and `app/index.tsx`).
  A member who reopens the site signed in goes to Today, except that one with no username is held on the username step.
  (Between 27 Nov and 29 Nov 2026 this was broken: `/` sent everyone signed in to Today, so a new member skipped all three.)
- **ONB-5** On `allirun` builds there is **no wallet-ready screen**: `isNewAccount` is always false and the route
  `onboarding/wallet` is unreachable (WAL-L1).

### 4.2 Run and rewards

- **RUN-1** A run records steps from the phone's pedometer (the browser's motion sensor on the web) and, on a phone, a GPS
  track for the route and distance. GPS never gates or judges a run, and a run with no track is valid.
- **RUN-2** A run uses a run credit. The live site follows ALLIAPP-Current: starting needs at least one run cycle but uses
  none; every 200 credited steps is one reward that uses one cycle and pays stars by shoe tier. The app shows the live
  counter from the rules the server returns at start.
- **RUN-3** Everything the user sees is a **preview**. The server recomputes distance, steps, the day's total, the shoe
  multiplier and the stars; the app never sends a number to be credited (`architecture.md` section 1).
- **RUN-4** Reward maths lives in pure modules (`src/features/run/{geo,steps,rewards,shoes,credits}.ts`) with no clock,
  storage or network, so the server can import the identical code. They must stay in step: a divergence shows as a user
  told one number and credited another.
- **RUN-5** Steps are credited as the pedometer reports them. The app's preview and the reference server bound them by
  cadence (at most 300 steps a minute per window); the live back end has no per-minute cap (`maxStepsPerMinute` is 0).
  Judging steps without GPS was a deliberate decision of 2 Nov 2026 (`architecture.md` section 3).
- **RUN-6** A run keeps recording with the screen off through a background location task. This is built but **has not
  been run on a phone** (section 9).
- **RUN-7** An in-progress run is saved to local storage every 10 s so it can be resumed. (A long track is large for
  AsyncStorage; moving it to SQLite is a known gap.)
- **STAR-1** Stars exchange for ALLI held in the ALLI APP balance through the swap screen (`app/run/stars.tsx`). The swap is closed on
  the live site until staff price ALLI and switch it on.

### 4.3 Wallet and balances

**On the live site (`allirun`)**: the wallet is **custodial**. Members hold balances on the platform.

- **WAL-L1** The app does **not** create, show or store a self-custody wallet for a live-site member: no recovery phrase,
  no private key, no `onboarding/wallet` screen. `allirunWallet.getAccount()` never returns an address; it throws the
  "Coming soon" error. (This replaces the browser-made wallet of 14 to 24 Nov 2026; see the incident below.)
- **WAL-L2** The Wallet tab shows: the USDT balance (deposit, withdraw, **Buy Run Membership** with price and days); the
  ALLI balance as one total with "from stars" and "deposited" underneath, with **Deposit ALLI** and **Withdraw**; and a
  row titled **Your wallet** that shows and copies the member's **deposit address**.
- **WAL-L3** Any address shown as the member's wallet, deposit or receive address on the live site is the deposit
  address (`depositAddress` from `GET /api/me`). If the server returns none, the row is hidden.
- **WAL-L4** The deposit screens tell the member to send **only** USDT (or, on the ALLI tab, ALLI) on BNB Smart Chain
  (BEP-20) to that address, and that it is credited once the transfer is confirmed.
- **WAL-L5** The withdrawal forms never pre-fill the destination. The member types or pastes it.
- **WAL-L6** `/wallet/send` and `/wallet/receive` open the USDT balance page's Withdraw and Deposit tabs on the live
  site. The "Token wallet" preview (total balance, Send, Receive, Swap, Card, token list, activity) does not appear.

**Outside the live site (`mock`, `live`)**: the wallet is a placeholder.

- **WAL-N1** The account comes from `GET /v1/wallet/account` (or a mock address) with a `custody` field that is only a
  placeholder. **The custody model is undecided** (`CustodyModel`: custodial, self-custody, MPC, WalletConnect;
  `README.md`, "Key custody"). USDT is decided as custodial; ALLI is not.
- **WAL-N2** Signing is stubbed: `EthersChainClient.transfer()` throws rather than pretend. The read path (balances,
  fee estimates) is real against any BSC RPC.
- **WAL-N3** The wallet-ready screen, the recovery-phrase backup banner and the Send and Receive screens exist in these
  modes as design previews. No key is generated or stored by them.
- **WAL-N4** Whatever custody model is chosen, the app must never keep a key, seed or session token in plain storage.
  `kv.ts` is for preferences only; secrets go through `secure.ts`.

**Incident 2026-11-24.** From 14 Nov 2026 the live site generated a wallet in the member's browser at sign-up
(`Wallet.createRandom()`, shown once, address saved) and the Wallet tab offered its address to copy next to the Deposit
button. A member sent ALLI there instead of to her deposit address; nothing credits that address and she had not kept the
phrase. WAL-L1 to WAL-L6 are the fix (PRs #62 and #63). The record is in ALLIAPP-Current's `docs/project-spec.md`.

### 4.4 Account and balance

- **ACC-1** The USDT balance page (`app/account/balance.tsx`) has Deposit, Buy and Withdraw tabs. Buying a membership or
  extra runs is one call that either completes or does not.
- **ACC-2** Money-moving calls carry an idempotency key so a double tap cannot act twice.
- **ACC-3** Account pages cover username (set once), password, appearance (System, Light, Dark) and notifications.
- **ACC-4** The app shows the bell and notices from the server; optional e-mails can be turned off.
- **ACC-5** Every list loads on its own. A failed list shows "Couldn't load this list. Try again"; a failed account load
  shows "We couldn't load your account" with Try again and Sign out.

- **ACC-6** A member with no running membership sees a popup on Today: **join** (never had one: benefits and price) or
  **expired** (the end date, what stops without it, what they keep). Its button opens Account › USDT balance › Buy.
  It shows once per launch, and "Don't show this again today" hides it for that member until their next local day. Price,
  days and benefits come from the live settings; a benefit is listed only when the settings give it. The picture carries
  no words (`src/features/membership/`, art in `assets/images/membership/`).

### 4.4a Sending to another member

- **TRF-A1** The Withdraw tab accepts a member's **deposit address** or `@username` as the destination. The app looks the
  member up first (`GET /api/me/transfers/lookup`) and shows who will receive it. Sending is `POST /api/me/transfers`:
  instant, final and free; no chain transaction. It follows the server's rules (ALLIAPP-Current `TRF-1` to `TRF-6`).
- **TRF-A2** It is **off** on the live site until staff switch on `transfersEnabled`; while it is off the member sees why,
  and a paused withdrawal switch does not block an instant send to a member.
- **TRF-A3** A transfers screen lists what the member sent and received; both sides get a notice.

### 4.5 Invite and team

- **REF-1** One link and one team per programme. ALLI RUN pays as the live back end does: commission per generation on
  every membership and on extra runs (percent levels only), credited at once to the sponsor's USDT balance, nothing for a
  sponsor whose membership has lapsed.
- **REF-4** Each referral programme shows its own link with a **QR code and a copy button** (`absoluteInviteUrl()` gives the full link on every platform).
- **REF-2** The team screen draws a list and an org chart from opaque keys. It never receives internal ids or e-mails.
- **REF-3** Garden and Market programmes pay with roll-up and are not live. Their proposed rates are placeholders
  (`referral-programs.md`).

### 4.6 Garden, Market, quests, card

The **Garden** is built (the server side is ALLIAPP-Current spec, section 4.12) and ships switched off: until staff switch it
on, the Garden tab says "Garden is almost ready". Market, quests and the card are not live; on `allirun` builds their
screens are shown blurred behind a "Coming soon" cover with nothing tappable (`SoonCover`, `comingSoon()`).

- ~~**GAR-1** Garden v2 as two trees (Mango and Cherry) with hidden fruit paid when picked and a six-month lock.~~
  **Retired 2 Dec 2026:** replaced by GAR-3 to GAR-12 (the client's five-pool staking sheet).
- **GAR-2** The earlier tree-care game (water, sun, soil, minigames, weekly community quest) is in the code and passes its
  tests, but the Garden economy replaced it. Only the Today tab's Garden card still uses it (behind a cover).
- **GAR-3** The Garden tab shows **one page per tree**, reached by its name in one row above the pages, by arrows at both
  sides (they go round) or by swiping. The member's **tree comes first**; right under it the **portfolio** (what they have
  picked up and the collect button, then ALLI staked, the trees held and what one membership sale pays across every pool),
  then the pool. The invite banner is at the bottom. The trees: 🍎 Apple (pool 1, OTC stakers),
  🍊 Orange (pool 2, ALLI RUN members), 🥭 Mango (investors), 🍒 Cherry (the USDT tree). A page shows how full the pool is,
  the pool's share of each sale, the member's trees and share, what they get per membership sale, and their stakes with
  each one's lock.
- **GAR-4** A member **stakes ALLI** or **buys seeds with USDT** from their in-app balance, whichever staff set for that
  pool (`currency`; USDT for the USDT tree and ALLI for the rest at the start) (`app/garden/stake`):
  a whole number of trees, typed or set with − and +, up to the room in the pool. When the balance is short the page says
  by how much and that only money in ALLI APP counts, after reading the balance again. Then the share after, a confirm sheet, and the lock and
  what the trees come out as (`returnPerSeed` in `returnCurrency`, ALLI or USDT, set by staff per pool) stated before
  they pay. The app sends back the `terms` it showed, and the server refuses if they have changed. Rewards are described as variable and not guaranteed.
- **GAR-5** When a member **cannot** stake in a pool the page says why in one line (given by the ALLI team; not open; for OTC
  stakers on the whitelist, with "contact the ALLI team"; for ALLI RUN members, with a button to activate a membership;
  pool full). The server is authoritative.
- **GAR-6** What a sale paid a staker is already in their wallet. **Pick up your fruit** shows it in a popup (the amount per
  tree and in total, and the balance) and moves no money; the statement lists every pick-up (CSV on the web). The app
  never has an amount before it is picked up, only fruit counts. From the tree or the collect button, up to five fruit first
  fly into **Picked up so far**, which counts up to the new total; the popup follows within two seconds. With reduced
  motion, or no fruit on the tree in view, the popup opens at once.
- **GAR-7** **Collect all fruit** on the portfolio picks up every planting at once. When more than one has fruit and the
  admin-set fee is above 0, the button states the fee in ALLI and a confirm sheet shows it first; the popup shows it taken.
  Each planting also has its own free pick-up, and a tap on a tree picks up its fullest planting.
- **GAR-8** After a stake's lock the member can **take any number of trees out** (`app/garden/unstake/[id]`): the ALLI or USDT they get,
  the share after, a receipt. Before then the page shows the lock and the days left.
- **GAR-9** The **owner's pool has no tree**. Whoever holds it sees an "Owner dividends" card and the **dividend report**
  (`app/garden/dividends`): share, what one sale pays, today, 7 days, 30 days and all time, the last 14 days as bars, the
  latest payments and the holdings.
- **GAR-10** The first **morning dew** of the day grows the member's seeds into trees; a seed's fruit wait in a basket. It
  changes no balance.
- **GAR-11** `allirunOrchard` (`src/services/api/orchard.ts`) maps `/api/me/garden/*`; stake, buy and unstake send an
  `Idempotency-Key` that survives until the server answers. The demo and `npm run web` use a mock with a sample orchard. The
  old `/garden/plant`, `/garden/shop` and `/garden/sell/:id` redirect to the new screens.
- **GAR-12** The scene is a **placeholder** drawn with React Native views (no CanvasKit download); the commissioned art
  replaces it without changing the props.
- **MKT-1** Market sells physical goods for ALLI or USDT; orders follow a payment intent quoted by the server.
- **CARD-1** The card is a waitlist until a licensed issuer is chosen. The app holds at most the last four digits.

### 4.7 Look and platform behaviour

- **UI-1** Light and dark themes from the TrackFit kit in ALLI green, switchable in Appearance. Type is Urbanist
  (JetBrains Mono for addresses and transaction hashes).
- **UI-2** Layouts work from phone width to a wide desktop browser.
- **UI-4** Every screen with a back arrow works when it is the first screen (a page reload, a shared link): with no history
  the arrow goes to the tabs root (`README.md`, "Web navigation").
- **UI-5** Opened from an icon on a phone's home screen, the site has no browser bar. **Pulling down** from the top of a screen
  reloads it, keeping the member signed in and on that screen (`src/features/refresh`). Not during a run, a game or the
  sign-in steps, on a form, with a sheet open, or without a connection. An ordinary browser tab keeps its own.
- **UI-3** `showAlert` works in a browser (React Native Web's `Alert` does nothing): one button is `alert`, a cancel plus
  one action is `confirm`.
- **ERR-1** The live builds (web and phone) report their own failures to the back office's Error Logs: a screen that
  fails to draw, an unhandled error, and a crash (a phone crash that cannot be sent is sent at the next launch). Sent:
  message, stack, the screen's route pattern, platform and app version; each problem once, ten at most per launch. Not
  sent: the server's own refusals, lost signal, scripts other apps' browsers add to the page, anything the member typed. The demo reports nothing
  (`src/services/errorReport.ts`; ALLIAPP-Current `ADM-10`).
- **ERR-2** On the live builds a signed-in member can **report a problem** from a button on every screen (not during a
  run, a game or the sign-up steps): what went wrong and an optional screenshot. The screen, platform, app version,
  device and the last ten failures in the app go with it. Staff reply in the back office; the reply arrives as a
  notification and an email (`src/features/support`; ALLIAPP-Current `ADM-11`).

---

## 5. Architecture constraints

- **ARC-1 Trust boundary.** The phone is hostile. Anything that decides how much ALLI exists, who is a member, or what a
  balance is lives on the server (`architecture.md` section 1).
- **ARC-2 Pure domain modules.** `rewards.ts`, `geo.ts`, `steps.ts`, `shoes.ts`, `credits.ts` and `growth.ts` take values
  and return values.
- **ARC-3 Typed service boundary.** Every `src/services/api/*` module exposes one interface with a live and a mock
  implementation, chosen by `EXPO_PUBLIC_DATA_SOURCE`.
- **ARC-4 Randomness.** Anything that generates keys needs a secure random source. On the web that is the browser's
  `crypto.getRandomValues`. On native, `react-native-get-random-values` supplies it and warns when only an insecure
  fallback is available. Any future key generation must fail rather than fall back.

---

## 6. Economics: what is real and what is placeholder

The numbers in `rewards.ts`, `shoes.ts`, `credits.ts`, `catalog.ts` and `rules.ts` are **placeholders** that make the UI
legible. They are not a balanced economy. The live site uses the values staff set in the back office.

| | App placeholder | Live site (ALLIAPP-Current settings) |
|---|---|---|
| Reward | 6,000-step daily quest pays 1 star × tier multiplier (1×, 3×, 5×) | Every 200 steps is one reward: Leather 1 star, Silver 1, Gold 2 |
| Star value | 1 star = 1,000 ALLI | `starValue` USDT of ALLI at a staff-set `alliPriceUsdt`; swap closed until set |
| Run credit | One per recorded run | A cycle is used per reward; membership adds 30 (Silver, Gold) or 1 (Leather) |
| Membership | 25 USDT for 30 days | Settings; default 25 USDT, 30 days |

The shoe tier is the emission curve and nothing in the live site sells shoes yet; tier follows membership and direct
referrals. Model any change against the tier mix, not the head count (`architecture.md` section 4).

---

## 7. Non-functional requirements

- **NFR-1** No secrets in the bundle (ENV-2). No keys, seed phrases or tokens in `kv`.
- **NFR-2** Every screen renders with mocks and no network (ENV-1).
- **NFR-3** CI must be green before merge: typecheck, lint (0 errors), jest, and an `expo export` for web, Android and
  iOS. `npm run doctor` is deliberately not in CI because it calls external services.
- **NFR-4** The web build must work without Skia. Screens that need it fall back to a caption.
- **NFR-5** Accessibility: interactive elements have roles and labels (for example the copy buttons and the wallet row).
- **NFR-6** The app never states a number the server will not honour: landing and purchase text read live values.

---

## 8. Decisions

| ID | Decision | Date |
|---|---|---|
| DEC-1 | **No self-custody wallet on the live site.** The browser-made sign-up wallet, the token-wallet preview and every use of that address are removed. Members use their deposit address | 24 Nov 2026 |
| DEC-2 | **USDT is custodial**, as on the live ALLI APP back end | Nov 2026 |
| DEC-3 | **The web build is the member site until the store release**, which waits for the DUNS number | Nov 2026 |
| DEC-4 | **Steps judge a run, GPS does not** | 2 Nov 2026 |
| DEC-5 | **Referral programmes are separate** per feature, each with its own tree and rates | Nov 2026 |
| DEC-6 | **Withdrawing to another member's deposit address is an instant transfer**, not a refusal | Nov 2026 |
| DEC-7 | **The brand is ALLI APP**; "ALLI RUN" is the walking feature only. Code, route and process names keep the old names | Nov 2026 |
| DEC-8 | **The Garden is ALLI staking in five pools, paid straight into the wallet at every sale**, replacing the two-tree hidden-fruit design. A tree is 1,000,000 ALLI. Pool 1 is for the client's OTC stakers (whitelist), pool 2 for ALLI RUN members; staff can give trees in any pool | 2 Dec 2026 |
| DEC-9 | **The owner's pool is shown as a dividend report, not a tree** | 2 Dec 2026 |

---

## 9. Not built, and known gaps

| Item | State |
|---|---|
| Custody model for ALLI and for any on-device wallet | **Undecided.** `CustodyModel` has four options; signing is stubbed |
| On-chain token wallet | Not live; not on the live site by DEC-1 |
| Device attestation (Play Integrity, App Attest), platform step data, account-level analysis | Not built. Today the server checks only that a token is present |
| Background recording on a real phone | Built, **unverified on a device** |
| Android APK and iPhone build | Not built or tried. Needs ALLIAPP-Current with migration 019 |
| Contracts (`AlliToken`, `RewardClaim`, `PaymentRouter`, `AlliShoes`, `ReferralPayout`) | Written and tested, **not deployed or audited** |
| NFT shop and Gold purchase | Not built; mint job not written |
| Card | Waitlist; issuer not chosen |
| Maps | The run route is a schematic, no tiles |
| Garden: other daily activities, Journal, cosmetics, commissioned art, the Today-tab card | Not built. The Garden's staking, screens and reports are built and ship off; the scene is a placeholder (GAR-12) |
| Light theme | Exists; keep both in step |

---

## 10. Acceptance and verification

| Check | How | Expected |
|---|---|---|
| Typecheck, lint, tests | `npm run typecheck`, `npm run lint`, `npm test` | No errors; all tests pass (434 tests in 37 suites on 2 Dec 2026) |
| Bundles | CI `Bundle (web)`, `(android)`, `(ios)` | Green |
| No wallet at sign-up | Run the `allirun` web build against a back end that reports a new member; open `/onboarding/wallet` | No wallet screen; the member lands on Today |
| Wallet tab | Open `/wallet` | USDT and ALLI sections; "Your wallet" shows and copies the deposit address; no Token wallet section |
| Send and receive | Open `/wallet/send` and `/wallet/receive` | Land on the balance page's Withdraw and Deposit tabs |
| Withdrawal forms | Open the ALLI and USDT withdraw tabs | Destination is empty until the member types it |
| Welcome page | Open `/welcome` signed out | Talks about the deposit address; no promise of a wallet at sign-up |
| Garden, off | Open `/garden` on a build whose back end has the Garden off, as a member with no stakes | "The Garden is almost ready"; no sample data |
| Garden, on | In the demo (`/demo/garden`) | A portfolio, four trees with fruit, a pick-up popup, Collect all with its fee, the owner's dividend report, stake and take-out screens |

---

## 11. Related documents and change log

- [`README.md`](../README.md), [`architecture.md`](architecture.md), [`referral-programs.md`](referral-programs.md),
  [`garden-staking-design.md`](garden-staking-design.md) (section 0 is what is built), [`handoff/`](handoff/) (garden, native
  apps, run feature).
- [`flows/sign-in-onboarding.md`](flows/sign-in-onboarding.md): the sign-up, log-in and onboarding flow as it runs (the "before" for any change to ONB-1 to ONB-8).
- ALLIAPP-Current: `docs/project-spec.md`, `README.md`, `docs/handoff/live-site.md`.

| Date | Change |
|---|---|
| 24 Nov 2026 | v1.0. First written specification. Records DEC-1 and the 2026-11-24 incident |
| 29 Nov 2026 | v1.1. ONB-9 (steps forced after sign-in; fix for the 27 Nov regression), ONB-6 to ONB-8, TRF-A1 to A3, REF-4, UI-4, DEC-6, DEC-7; section 12 (keeping this current) added |
| 1 Dec 2026 | The Garden screens, first as two trees (alli-app #78, #79) |
| 2 Dec 2026 | **v1.2.** The Garden as five pools (GAR-3 to GAR-12, GAR-1 retired, DEC-8, DEC-9): portfolio, a page per tree, stake, take ALLI out, the pick-up popup, the owner's dividend report (#80); pool rules and whitelists, collect all fruit with an ALLI fee (#81) |
| 2 Dec 2026 | The specification and the Garden handoff brought up to date (CR-A8). This change |
| 22 Dec 2026 | The app reports its errors to the back office (ERR-1) |
| 22 Dec 2026 | The membership popup: join, and expired (ACC-6) |
| 22 Dec 2026 | Members can report a problem from any screen (ERR-2) |
| 23 Dec 2026 | A way out of the browsers inside LINE, Facebook, Messenger, Instagram and X, for Google sign-in (ONB-7) |
| 24 Dec 2026 | The number of trees can be typed, and a short balance is explained (GAR-4, CR-A16) |
| 24 Dec 2026 | Arrows and names to move between trees (GAR-3, CR-A17); pull to refresh from the home screen (UI-5, CR-A18) |
| 25 Dec 2026 | The Garden opens on the tree; picked fruit fly into the total (GAR-3, GAR-6, CR-A19) |

---

## 12. Keeping this specification current

The client changes requirements often. The rule is the same as in ALLIAPP-Current (`docs/project-spec.md`, section 15):

1. **Change the requirement first.** Edit the numbered line (or add the next free number in its group) in the same pull
   request as the code. Never reuse an ID; a retired requirement is struck through, not deleted.
2. **Add a line to the change log** (section 11) and a row to the register below.
3. **If the live site is affected**, make the matching change in ALLIAPP-Current's spec and link the two.
4. Update the README or handoff only where a command, a rule or a trap changed.

| CR | Date | Request | Touches | State |
|---|---|---|---|---|
| CR-A1 | 25 Nov 2026 | Rename the product to ALLI APP | DEC-7 | Done |
| CR-A2 | 25 Nov 2026 | Members can send to each other | TRF-A1 to A3, DEC-6 | Done; off on the live site until staff switch it on |
| CR-A3 | 28 Nov 2026 | Stronger passwords; QR and copy per programme; the front page decided by session | ONB-6, ONB-8, REF-4 | Done |
| CR-A4 | 1 Dec 2026 | "Build the Garden screens in alli-app" | GAR-3 to GAR-11 | Done (#79) |
| CR-A5 | 2 Dec 2026 | The client's staking sheet as five pools (Apple, Orange, Mango, owner, USDT tree), paid straight to the wallet, a popup on pick-up; Coconut to Apple and Banana to Orange; the owner's pool as a dividend report | GAR-3, GAR-6, GAR-9, DEC-8, DEC-9 | Done (#80) |
| CR-A6 | 2 Dec 2026 | Pool 1 for the client's OTC stakers (whitelist) and pool 2 for ALLI RUN members; whitelists and trees given by staff (server side) | GAR-5 | Done (#81) |
| CR-A7 | 2 Dec 2026 | Many trees of several kinds; a button that collects all fruit at once, with an admin-set fee in ALLI | GAR-7, GAR-8 | Done (#81) |
| CR-A8 | 2 Dec 2026 | Update handoff, handover and project spec to be up to date | this document, `docs/handoff/garden.md` | Done (this change) |
| CR-A9 | 22 Dec 2026 | Collect errors from the member app too | ERR-1 | Done (#92) |
| CR-A10 | 22 Dec 2026 | Members report a problem from the page they are on | ERR-2 | Done (#93) |
| CR-A11 | 22 Dec 2026 | A popup for people who are not members (benefits, price, link to buy) and for expired memberships (what they lose, link to renew) | ACC-6 | Done (#94); live with the next ALLIAPP-Current deploy |
| CR-A12 | 23 Dec 2026 | Google sign-in for people who open links in LINE, Facebook, Instagram and X | ONB-7 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A13 | 23 Dec 2026 | Staff choose whether each tree is sold for ALLI or USDT | GAR-4 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A14 | 23 Dec 2026 | Trees paid for in one token can come out as another, at an amount staff set (Orange: 50 USDT in, 500,000 ALLI out) | GAR-4, GAR-8 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A15 | 23 Dec 2026 | Garden entries and transfers named in the USDT and ALLI history, so a buy-back refund is recognisable | GAR-8 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A16 | 24 Dec 2026 | Members could not tell why Orange could not be bought; the number of trees can be typed, keeping − and + | GAR-4, GAR-8 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A17 | 24 Dec 2026 | Members could not find the other trees: arrows and names to move between them | GAR-3 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A18 | 24 Dec 2026 | Pull down to refresh for members who open the site from their phone's home screen | UI-5 | Done (this change); live with the next ALLIAPP-Current deploy |
| CR-A19 | 25 Dec 2026 | Show the tree first in the Garden, and animate collecting fruit | GAR-3, GAR-6 | Done (this change); live with the next ALLIAPP-Current deploy |
