# Alli server — ALLI RUN rewards

Fastify + Postgres backend for the ALLI RUN loop: identity, run validation, the
daily quest, the star ledger, and the ALLI payout. It also carries everything the live
ALLI Run back end (NekoBite/ALLIAPP-Current) does: custodial USDT balances, memberships and
extra runs bought from them, the ALLI RUN commission, deposits, withdrawals with a payout
worker, a protected treasury, usernames, member passwords, versioned settings, maintenance
mode, invite-only sign-up and the back office. See "Custodial USDT and the ALLI RUN commission".

It lives in this repo rather than its own for one reason. The reward rules are
in `src/features/run/{geo,steps,rewards}.ts`, written as pure functions, and this
server imports **those exact modules** through `src/shared/run.ts`. The phone
computes a preview with them; the server recomputes the authoritative answer with
the same code. A second implementation would drift, and the first symptom of
drift is a user shown one number and credited another.

## Run it

```bash
createdb alli                       # or point DATABASE_URL at any Postgres 16
cp server/.env.example server/.env  # then set TOKEN_SECRET
npm run dev --workspace server      # migrates, then listens on :8080
```

```bash
npm run typecheck --workspace server
npm test --workspace server   # needs DATABASE_URL; see "Tests" below
npm run migrate --workspace server
```

`GET /health/ready` reports whether redemption is wired up and which attestation
mode is active — worth checking first when something 503s.

## The trust boundary

This is the whole point of the service, so it is worth being explicit.

**What the client sends:** the pedometer's raw running totals, the raw GPS track
(optional: steps are credited without GPS), a client-generated run id, and the
runner's local calendar day.

**What the client does not send:** distance, moving time, rejected-fix count, the
credited step count, the day's running total, the shoe multiplier, or the stars.
Not because the app is polite about it — because there is nowhere in the request
body to put them. The server recomputes all of it from `stepSamples` (and `track`
for the distance shown), plus what it already knows about the account:

```
POST /v1/run/runs
  → summarizeTrack(track)                 drops bad fixes, sums distance: shown,
                                          never paid, never used to judge the run
  → creditStepSamples(samples, startedAt) credits each pedometer window, capped
                                          at what a person could walk in it
  → the day's steps so far, under the row lock
  → the account's shoe tier, from users.shoe_tier
  → calculateReward(stats, ctx)           the star, if the day crossed 6,000 steps
  → ledger entry, inside the same transaction as the run row
```

The quest is a running total over the runner's local day. A star is booked once
per day, against the run that crossed the line; every later run that day still
banks its steps and pays nothing.

`ctx` — the day's steps, whether it already paid, and the shoe tier — comes from
the database, never from the request. A multiplier the phone can set is a
multiplier the phone can set to 1000.

## Endpoints

```
POST /v1/auth/request-code   { email }              → 204 (always, see below)
POST /v1/auth/verify-code    { email, code }        → { token, expiresAt, user, isNew }
POST /v1/auth/logout                                 → 204
GET  /v1/auth/me                                     → user
PUT  /v1/auth/wallet         { address }             → user

GET  /v1/run/profile?day=YYYY-MM-DD → { starsBalance, starsEarnedToday, stepsToday, streakDays, shoeTier }
GET  /v1/run/runs                   → run history with reward breakdowns
POST /v1/run/runs                   → the authoritative reward for one run
POST /v1/run/stars/exchange         → { txHash, alli, starsBalance }
```

`request-code` answers 204 for a new address, an existing one, and a rate-limited
one alike. Distinguishing them would turn it into an account-existence oracle, so
the "too many codes" case is swallowed there on purpose.

Commerce and referrals (migration 006):

```
GET  /v1/run/entitlement                   → { runsLeft, runsThisMonth, extraRunsBoughtThisMonth, membership, serverTime }
POST /v1/payments/intents  { kind, … }     → a signed PaymentRouter quote (runs · membership · seed · shoe · order)
GET  /v1/payments/intents/:id              → { status, txHash }
POST /v1/garden/plots      { seedId, intentId? }
GET  /v1/market/products · /v1/market/orders[/:id] · POST /v1/market/orders
GET  /v1/referrals · /v1/referrals/:program · /v1/referrals/:program/downline · /v1/referrals/rates
POST /v1/referrals/attribute { code }
GET  /v1/wallet/account · /v1/wallet/transactions · /v1/wallet/prices
```

**A purchase is a signed quote, settled on chain.** The server prices it from the shared rules,
binds it to the member's wallet and a deadline, and signs it (EIP-712, `src/chain/signer.ts`).
`PaymentRouter` accepts only that price. `src/chain/watcher.ts` polls `Paid` events and calls
`confirmPayment`, which flips the intent and fulfils it — credits, membership, the paid order,
the shoe tier, and the referral commission — in one transaction, once per intent. With no router
or quote key configured every purchase answers 503 `payments_unavailable`, and planting stays free.

**A run spends a credit.** `submitRun` refuses (402 `no_run_credits`) when the balance is zero and
writes −1 against the run inside its transaction. `SIGNUP_RUN_CREDITS` grants a starting balance.

**Commission rates are data.** `referral_rates` (migration 007) holds a rate set per program with an
effective date; `ratesAt` returns the set in force, else the code defaults. `setRates` writes a whole set:
refused if it adds up to more than 100%, and never overwrites an existing moment. Each commission stores
the `rate_bps` it was booked at. Until the admin dashboard calls `setRates`, an operator does.

## Custodial USDT and the ALLI RUN commission

Ported from the live ALLI Run back end, rule for rule (migration 010, `src/custody/`, `src/account/`).

**Balances.** Each member has a USDT balance (`usdt_balances`) that always equals the sum of their
`usdt_ledger` rows; a debit is a conditional `UPDATE`, so a balance never goes negative under
concurrent requests, and the tests check the ledger against the balances. Amounts are NUMERIC(38,18):
no floating point anywhere.

**Deposits.** Every account has a unique `hd_index`; its deposit address is derived from
`DEPOSIT_XPUB` at `0/<hd_index>` (m/44'/60'/0'/0/<hd_index>). The server holds only the extended
PUBLIC key and refuses an xprv. `npm run worker:deposits` scans confirmed blocks for USDT transfers
into those addresses and credits each log once (`deposits (tx_hash, log_index)` is unique). The
sweeper that moves deposits to the treasury is not built yet; it needs the offline seed.

**Buying.** `POST /v1/account/membership` and `/v1/account/extra-runs` debit the balance, extend the
membership (stacking from its current end) or add run credits, and pay the commission, all in one
transaction, once per `Idempotency-Key`. Extra runs need an active membership and are capped per
calendar month. The same purchases paid on chain through PaymentRouter (USDT or ALLI) are booked as
sales too and pay the same commission on the USDT list price.

**The commission** (`payRunCommissions`, docs/referral-programs.md §2a): memberships pay every level,
extra runs the percent levels only; level g goes to the g-th ALLI RUN sponsor; a sponsor whose
membership has lapsed is skipped and their share is **not** passed up; commission is credited to the
sponsor's balance at once; the total never exceeds the price. Levels live in the versioned settings
(`settings_versions`), start at 0, and are set in the back office. Garden and Market keep their own
roll-up model and `referral_rates`.

**Withdrawals.** `POST /v1/account/withdrawals` takes the amount off the balance at once (so it cannot
be spent twice) and checks the switch, the minimum, the fee, the 24-hour limit and the address (not
the USDT contract, not one of our deposit addresses). An admin approves (up to 200 at a time) or
rejects with a reason the member sees; requests at or below `autoApproveBelow` skip review. Rejected,
cancelled and failed withdrawals are refunded in full.

**The payout worker** (`npm run worker:payouts`) is the only process with `PAYOUT_PRIVATE_KEY`, read
from `server/.env.payout`. It sends one withdrawal at a time from a hot wallet holding a small USDT
float plus BNB for gas, **saves the signed transaction before broadcasting it** and re-broadcasts that
same transaction after a crash, refunds a reverted or dropped transaction (after checking for a receipt
one last time), and reports a short float at `GET /v1/admin/wallet`.

**The treasury.** Set once from the shell (`npm run set-initial-treasury -- 0x…`). A change later needs
a super admin with a session under `RECENT_AUTH_MINUTES` old, a signature from the NEW wallet over a
one-time message, and `TREASURY_CHANGE_DELAY_HOURS` (default 24, an env var so an admin account cannot
shorten it) before it applies; every super admin is emailed and any of them can cancel.

**Accounts.** A member signs up with an emailed code, then chooses a password
(`PUT /v1/account/password`) and signs in with `POST /v1/auth/login`. An account with no password is
emailed a code instead. Ten wrong passwords pause the account for 15 minutes (the code still works);
replacing a password needs a session from a code in the last 15 minutes and signs every other session
out. Staff never have passwords. Usernames are chosen once (`PUT /v1/account/username`), unique ignoring
case, and are also invite links. `verify-code` and `oauth` take `ref` (a program code or a username):
a new account is placed under it at sign-up, and with `referralRequired` a new account needs one.

**Settings and maintenance.** `GET/PUT /v1/admin/settings/run` (+ `/history`): membership price, days
and run credits, commission levels, extra-run price/cap/commission, maintenance mode and message,
invite-only sign-up, and the withdrawal rules. Every save is a new version, validated whole, audited.
Maintenance mode answers 503 on the member API for everyone but staff; sign-in, `/v1/public/info`,
`/v1/status`, health and the back office stay open.

### Endpoints added

```
POST /v1/auth/login                 { email, password }   → session, or { needsPassword: true } (a code was emailed)
GET  /v1/account                    profile, balance, deposit address, membership, run credits, invite link, prices, withdrawal rules
PUT  /v1/account/username           { username }          set once
PUT  /v1/account/password           { password }
POST /v1/account/membership         Idempotency-Key       buy from the balance
POST /v1/account/extra-runs         { quantity }, Idempotency-Key
GET/POST /v1/account/withdrawals    { toAddress, amount }, Idempotency-Key
POST /v1/account/withdrawals/:id/cancel
GET  /v1/account/transactions       the USDT ledger, with commission generation and source
GET  /v1/account/downline           ALLI RUN team by generation: usernames only
GET  /v1/public/info · /v1/status   live price, levels, invite-only and maintenance state
GET  /admin/                        the back office (server/admin/index.html)
GET  /v1/admin/dashboard · members[/:id] · commissions · withdrawals · wallet · staff · audit.csv
POST /v1/admin/members/:id/suspend|restore|adjust-usdt · withdrawals/approve · withdrawals/:id/reject
PUT  /v1/admin/settings/run · users/:id/permissions
POST /v1/admin/treasury/challenge · treasury/change · treasury/:id/cancel
```

### The back office

`/admin/` serves one static page: staff sign in with an emailed code, and every page is gated by the
same permissions the API checks. Roles stay `super`, `admin` and `readonly`; a super admin can grant an
`admin` individual permissions (`view_finance`, `manage_members`, `process_withdrawals`,
`edit_commission`, `edit_settings`, `view_wallet`, `view_audit`, `change_rates`). Staff management,
balance adjustments and the treasury stay super-only. With `ADMIN_HOST` set, the back office and
`/v1/admin` answer only on that host, and that host serves nothing else. Check it after deploying:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://admin.allicoin.io/admin/   # expect 200
curl -s -o /dev/null -w "%{http_code}\n" https://api.alliapp.io/admin/      # expect 404
```

### Running it

```bash
npm run worker:deposits --workspace server          # needs BSC_RPC_URL, USDT_TOKEN_ADDRESS, DEPOSIT_XPUB
install -m 600 /dev/null server/.env.payout && echo 'PAYOUT_PRIVATE_KEY=0x…' >> server/.env.payout
npm run worker:payouts --workspace server           # its own process; the API never sees the key
npm run set-initial-treasury --workspace server -- 0xTreasuryAddress
npm run admin:bootstrap --workspace server -- you@example.com
```

Generate the deposit key offline, on a machine that is not connected, and put only the xpub on the server:

```bash
node -e "import('ethers').then(({HDNodeWallet})=>{const w=HDNodeWallet.createRandom(undefined,\"m/44'/60'/0'\");console.log('SEED (paper, offline):',w.mnemonic.phrase);console.log('DEPOSIT_XPUB:',w.neuter().extendedKey)})"
```

Before real money: run deposit → membership → commission → withdrawal end to end on BNB testnet
(`CHAIN_ID=97`, a test token as `USDT_TOKEN_ADDRESS`), then with a small real deposit. Set the
commission levels (they start at 0) and switch withdrawals on only once the payout wallet is funded.

## Correctness decisions worth knowing

**The ledger is the truth.** Balance is `SUM(delta)`, not a column. A cached
balance is faster and impossible to audit; here, "why do I have this many stars"
always has a row-by-row answer.

**The quest is held under a row lock.** `submitRun` takes `SELECT … FOR UPDATE`
on the user before reading the day's step total. Without it, two runs uploaded at
the same moment each read "no star yet today" and each pay one. There is a test
for exactly this — ten quest-clearing submissions at once, one star out.

**A retried upload credits once.** `runs (user_id, client_run_id)` is unique, and
a duplicate submission returns the stored result instead of erroring, so the
client's retry loop stays simple. Without this a flaky connection is a star
printer.

**A rejected run is still recorded.** The run row is written with its flags and
no ledger entry, so the user can see *why* they earned nothing rather than
watching a run vanish.

**The exchange debits before it pays, in two transactions.** The stars come out
and a `pending` redemption row is committed; only then is the transfer broadcast.
The reverse order means a crash between the two pays out tokens the ledger never
charged for. A crash in the current order leaves a `pending` row — recoverable,
and visible to the reconciler query in `redemptions_pending_idx`.

**The exchange refuses rather than fakes.** With no ALLI contract deployed,
`assertRedemptionAvailable()` throws 503 *before* any stars move. The user keeps
their stars and gets a straight answer.

**Payout is a transfer, not a mint.** The relayer sends from a treasury float
that has to be topped up. That caps the blast radius of a bug in the reward math
at the float's balance rather than at the token's total supply.

## Tests

```bash
DATABASE_URL=postgres://... npm test --workspace server
```

They run against real Postgres, not a mock. The behaviours worth testing here —
the once-a-day quest under concurrency, the unique index on retries, the refund path — are
exactly the ones a fake database papers over. CI runs a `postgres:16` service for
the same reason. Writing them this way caught a real bug before this shipped: a
column referenced in the refund query that the schema did not have.

## Sign-in

`POST /v1/auth/request-code` and `/verify-code` are the email road. `POST /v1/auth/oauth` is the
provider road: the phone sends the authorization code from Google, Facebook or X plus its PKCE
verifier and redirect URI, and the server exchanges the code with the client secret from the
environment (`server/src/auth/providers.ts`), asks the provider for the profile, and links or
creates the account by the provider's user id. A verified email links to an existing account; an
unverified one never does, since that would be a takeover. X gives no email, so `users.email` is
nullable (migration 004). A provider with no credentials in the environment answers 503 for that
provider only.

## Garden and weekly quest

`server/src/garden/` and `server/src/quests/` back the Garden tab and the community quest with
the same engine the phone previews with, imported through `src/shared/garden.ts`. Every garden
call locks the user's row, settles every plot to now, then acts; claims and fertiliser charges are
`star_ledger` rows with reason `garden`, quest payouts with reason `quest`. Finished quest weeks
are closed on the first read after Monday 00:00 UTC. See docs/architecture.md §6.

The test files run serially (`--test-concurrency=1`): each truncates the shared database, and the
migrator takes an advisory lock so two processes cannot apply the same file.

## Not built yet

- **Attestation is a shape, not a defence.** `ATTESTATION=required` checks that a
  token is *present*; nothing verifies it against Play Integrity or App Attest.
  Until that lands, the client-side rules raise the cost of faking a run without
  preventing it, and the daily cap is the real backstop.
- **No reconciler.** Redemptions stranded `pending` by a crash need a job to
  check the chain and settle or refund them. The index is there; the job is not.
- **No sweeper.** Deposits land in per-member addresses derived from the xpub; moving them to the
  treasury needs the offline seed and is a separate job, not written. `deposits.swept_at` and the
  back office's "unswept deposits" figure are ready for it.
- **No shoe minting job.** A `shoe` payment raises `users.shoe_tier` (the multiplier
  follows it), but nothing mints the matching `AlliShoes` NFT yet.
- **No ReferralPayout publisher.** Garden and Market commissions are booked in `commissions`; the job
  that builds and publishes Merkle roots from them is not written. (ALLI RUN commissions are credited
  to the USDT balance and withdrawn, so they do not need it.)
- **Card endpoints.** No issuer is chosen, so `/v1/card/*` has no server side.
- **Garden multiplier is not wired in.** Planted trees are meant to contribute to
  the reward (see `docs/architecture.md`); nothing reads that bonus.
