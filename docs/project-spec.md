# ALLI app: project specification

| | |
|---|---|
| Repository | NekoBite/alli-app (this repo): the client app for Android, iPhone and the web, plus a reference server and contracts |
| Companion | [NekoBite/ALLIAPP-Current `docs/project-spec.md`](https://github.com/NekoBite/ALLIAPP-Current/blob/main/docs/project-spec.md): the production back end the live site runs on |
| Version | 1.1, updated 29 November 2026 against `main` at the merge of PR #74 (1.0: 24 November, PR #63) |
| Status | The **web build is live** at alliapp.io. The phone apps are not in the stores and no APK has been tried on a device. Garden, Market, quests, NFT shoes and the card are designed but **not live** |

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
| **Today** | Greeting, the "Buy Run Membership" call to action, invite banner, step dial | Yes |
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

Not live on alliapp.io. On `allirun` builds these screens are shown blurred behind a "Coming soon" cover with nothing
tappable (`SoonCover`, `comingSoon()`). Their design:

- **GAR-1** Garden v2 is ALLI's staking feature drawn as an orchard: Mango (1,000,000 ALLI per seed, planted by
  staff for OTC investors) and Cherry (100 USDT per seed, planted by members). Both pay **USDT** from fruit, six-month lock, sold
  back for principal in ALLI at the purchase-day price. Full design and open questions:
  [`garden-staking-design.md`](garden-staking-design.md) and ALLIAPP-Current `docs/garden-design.md`.
- **GAR-2** The earlier tree-care game (water, sun, soil, minigames, weekly community quest) is in the code and passes its
  tests, but the v2 design replaces the economy.
- **MKT-1** Market sells physical goods for ALLI or USDT; orders follow a payment intent quoted by the server.
- **CARD-1** The card is a waitlist until a licensed issuer is chosen. The app holds at most the last four digits.

### 4.7 Look and platform behaviour

- **UI-1** Light and dark themes from the TrackFit kit in ALLI green, switchable in Appearance. Type is Urbanist
  (JetBrains Mono for addresses and transaction hashes).
- **UI-2** Layouts work from phone width to a wide desktop browser.
- **UI-4** Every screen with a back arrow works when it is the first screen (a page reload, a shared link): with no history
  the arrow goes to the tabs root (`README.md`, "Web navigation").
- **UI-3** `showAlert` works in a browser (React Native Web's `Alert` does nothing): one button is `alert`, a cancel plus
  one action is `confirm`.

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
| Garden v2 | Designed, not started |
| Light theme | Exists; keep both in step |

---

## 10. Acceptance and verification

| Check | How | Expected |
|---|---|---|
| Typecheck, lint, tests | `npm run typecheck`, `npm run lint`, `npm test` | No errors; all tests pass (409 tests in 34 suites on 29 Nov 2026) |
| Bundles | CI `Bundle (web)`, `(android)`, `(ios)` | Green |
| No wallet at sign-up | Run the `allirun` web build against a back end that reports a new member; open `/onboarding/wallet` | No wallet screen; the member lands on Today |
| Wallet tab | Open `/wallet` | USDT and ALLI sections; "Your wallet" shows and copies the deposit address; no Token wallet section |
| Send and receive | Open `/wallet/send` and `/wallet/receive` | Land on the balance page's Withdraw and Deposit tabs |
| Withdrawal forms | Open the ALLI and USDT withdraw tabs | Destination is empty until the member types it |
| Welcome page | Open `/welcome` signed out | Talks about the deposit address; no promise of a wallet at sign-up |

---

## 11. Related documents and change log

- [`README.md`](../README.md), [`architecture.md`](architecture.md), [`referral-programs.md`](referral-programs.md),
  [`garden-staking-design.md`](garden-staking-design.md), [`handoff/`](handoff/) (garden, native apps, run feature).
- [`flows/sign-in-onboarding.md`](flows/sign-in-onboarding.md): the sign-up, log-in and onboarding flow as it runs (the "before" for any change to ONB-1 to ONB-8).
- ALLIAPP-Current: `docs/project-spec.md`, `README.md`, `docs/handoff/live-site.md`.

| Date | Change |
|---|---|
| 24 Nov 2026 | v1.0. First written specification. Records DEC-1 and the 2026-11-24 incident |
| 29 Nov 2026 | v1.1. ONB-9 (steps forced after sign-in; fix for the 27 Nov regression), ONB-6 to ONB-8, TRF-A1 to A3, REF-4, UI-4, DEC-6, DEC-7; section 12 (keeping this current) added |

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
