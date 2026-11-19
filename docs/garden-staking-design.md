# Garden v2: staking that grows fruit (design draft)

_Draft, 2026-11-19. For discussion with the owner and the client. Nothing here is built. It replaces the
game economy in `docs/handoff/garden.md`, but keeps much of the technical groundwork (see section 2)._

_**Both surfaces.** This design is for the app **and** the live web app (allirun.allicoin.io, which
serves this app's web build). Because the store release waits for DUNS, the web gets it first. How it
lands on the web app, the server and the back office is in **NekoBite/ALLIAPP-Current
`docs/garden-design.md`**._

## 1. The idea in one paragraph

The Garden is **ALLI's staking feature, presented as an orchard**. Each tree is one stake. The kind of
tree tells you what was staked: a **Mango** holds ALLI, a **Cherry** holds USDT. The tree grows as the stake
ages. Rewards come from a **share of ALLI Run revenue**. They are paid straight into the member's balance
the moment they are distributed, and each payout shows up on the tree as a **fruit**. Daily garden
activities are for fun only. They earn **collectibles and cosmetics**, and never change a balance, a
stake or a reward.

> Every run in ALLI Run brings rain to the Garden. The rain becomes fruit.

That sentence is the story that ties the two features together. It is also literally how the money
flows (section 6).

## 2. What changes from the current Garden design

| Current design (handoff) | Garden v2 | Why |
|---|---|---|
| A seed is **bought**: the price is spent | A tree is a **stake**: the principal stays the member's and can be withdrawn | Owner: staking feature |
| Water, sun and soil meters; rewards need care | **No care meters affect money.** Care is cosmetic | Investors cannot lose rewards for not tapping |
| Trees wilt, die, retire after 30 days | **Trees never die.** They live until withdrawn | A stake cannot die |
| Rewards in stars, fractions vs. whole-star columns | Rewards in **USDT (ledger) or ALLI (`alli_balance`)** | Removes open questions 2 and 3 of the handoff |
| Stars per day are fixed per seed | Reward = **share of a pool** funded by Run revenue | Owner: paid from Run commission, ratio adjustable |
| Sparkles you must tap to collect | **Paid instantly**; the fruit is the receipt | Client: instant payout |
| Minigames earn compost and practices that raise rewards | Minigames and activities earn **collectibles** | Owner: activities don't change stats |
| `runBonus` multiplies runs | **Dropped** | Garden no longer feeds back into Run |
| 5 seeds (Acacia, Neem, Teak, Mangrove, Ironwood) | **2 trees: Mango (ALLI), Cherry (USDT)** | Owner |

**Kept and reused:**
- The swipe-between-trees layout and the Skia stage work, including the procedural shapes and seasons.
- The three minigames' logic, which becomes daily activities.
- The weekly community quest maths, which becomes a community goal that unlocks cosmetics.
- The live-site conventions in `ALLIAPP-Current/docs/handoff/live-site.md`: ledger, idempotency, row
  locks, versioned settings and the back-office page pattern.

**Retired:** the meter/decay/death engine in `care.ts` and `rules.ts` as a reward engine; `starsPerDay`;
`runBonus`; the low-carbon reward multiplier; and the Postgres reference server's garden routes.

## 3. The core rule: two layers that never touch

```
┌──────────────────────── MONEY LAYER (server truth, audited) ─────────────────────────┐
│ stakes · reward pool · distributions · payouts · withdrawals                         │
│ ledger.post (USDT) · alli_entries (ALLI) · row locks · idempotency keys              │
└──────────────────────────────────────────────────────────────────────────────────────┘
                    ▲ reads only (to draw trees and fruit)
┌──────────────────────── PLAY LAYER (fun, low stakes) ────────────────────────────────┐
│ daily activities · collectibles · Garden Journal · cosmetics · streaks · friend visits│
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **Nothing in the play layer can write to the money layer.** No activity, streak, cosmetic or
  collectible changes a stake, a reward share or a payout.
- **Cosmetics never look like yield.** Nothing that makes the tree look more productive is sold or won.
  That rules out a "golden mango" skin that implies bigger fruit, extra fruit sprites, and a bigger
  canopy than the stake earns.
- **Why it matters:**
  - Anti-cheat stays simple. A cheated minigame gains a butterfly, not money.
  - The investor-facing numbers stay clean.
  - Nobody can argue that rewards depend on effort, which matters for how the product is described
    (see section 13).

## 4. The trees

| | Mango 🥭 | Cherry 🍒 |
|---|---|---|
| Staked currency | ALLI | USDT |
| Launch access | **Planted by staff only** (OTC investors) | _Open question:_ self-serve from the USDT balance at launch, or later? |
| Principal held in | ALLI stake record (custodied by the client, off-chain at first) | Moved out of `balances.available` through `ledger.post` into a stake |
| Fruit paid in | _Open question:_ ALLI to `alli_balance` (recommended), or USDT | USDT to the custodial balance |
| Reward pool | Mango pool | Cherry pool |
| Lock | Set per stake by staff (OTC terms) | A menu, e.g. 30, 90 or 180 days (settings) |
| Look | Golden-orange fruit, broad dark-green canopy | Pink blossom season, then deep red cherries |

- **Two pools, not one.** Each tree type has its own pool and shares it pro rata by the amount staked
  in that currency.
  - This avoids converting ALLI to USDT to weigh stakes against each other, so the ALLI price never
    moves anyone's share.
  - It lets the client tune each tree on its own.
- **Several stakes make several trees.** Each OTC deal or USDT stake is its own tree with its own lock
  date. The Garden shows them as an orchard (an overview), with one tree per page as designed today.

## 5. A stake's life

### Mango, first launch (staff-planted)

1. The investor buys ALLI from the client OTC, outside the app.
2. In the back office, staff open Garden, then **Plant a Mango for a member**, and enter:
   - the member
   - the ALLI amount
   - the lock end date
   - the OTC reference (deal number or payment reference)
   - a staff-only reason, and an optional note the member sees
3. _Recommended:_ **maker-checker**. A second staff member approves before the tree exists, because this
   creates a position worth real money. All of it is audited and idempotent.
4. The member gets a notification: "A Mango tree was planted for you". Their first visit plays a short
   planting moment.
5. Fruit starts with the next distribution.
6. At the lock end, **Withdraw stake** becomes available.
   - Phase 1: the ALLI returns to `alli_balance`.
   - On-chain sending comes when the ALLI payout pipeline exists. It is not built today.

### Cherry (self-serve, when opened)

1. The member chooses an amount and a lock from the menu. One transaction, with an `Idempotency-Key`:
   - debit through `ledger.post`
   - create the stake and its history row
2. Fruit starts with the next distribution, pro rata for the part of the period it was staked.
3. At the lock end, **Withdraw stake** credits the USDT back through `ledger.post`.

### Withdrawing (both trees)

- **Before the lock ends:** _open question._ Options:
  - not allowed (simplest)
  - allowed with a penalty that goes into the pool
- **Optional cooldown:** a few days between "withdraw" and the money arriving, with no fruit during
  that time. It stops people from parking money just before a payout. Time-weighting (section 6)
  already blunts that, so the cooldown is optional.
- **In the garden**, the tree is "transplanted to your wallet". It leaves a small signpost in the
  Garden Journal ("Mango #2, 182 days, 64 fruit"). Cosmetics stay with the member.
- **For investors**, the buttons say plain words ("Withdraw stake"). The metaphor is the decoration,
  not the label.

## 6. Where the fruit comes from: the rain pool

```
ALLI Run revenue (memberships + extra runs)
        │  × garden ratio  (setting, e.g. 5%)
        ▼
   Garden rain  ──── × split (setting, e.g. 60/40) ────►  Mango pool    Cherry pool
                                                              │              │
                                     each distribution, pro rata by stake × hours staked
                                                              ▼              ▼
                                                   fruit → alli_balance   fruit → USDT balance
```

### Funding

- Every Run purchase adds `price × gardenRatio` to the rain, recorded as one pool-inflow row that
  points at the purchase. That is O(1) per purchase and fully traceable.
- _Open question:_ is the ratio taken from **gross** revenue, or from what is left **after referral
  commission**?
  - Net is safer: it can never push the total payout on a purchase above its price.
  - Today's settings validation refuses commission above the price. The garden share must be added to
    that same check.
- The ratio and the split are **versioned settings**, edited in the back office. Each inflow row records
  the settings version it used, so a later change never rewrites the past. This is the existing
  convention.

### Distribution: what "instant" means

The client wants instant payouts. There are two honest ways to deliver that.

- **A. Daily drop (recommended for launch).**
  - The pool is distributed once a day, credited automatically with no claim button and no vesting.
  - One payout per stake per day becomes one fruit per day, which suits the tree.
  - It is simple to audit: one distribution row, N payout rows, one transaction.
  - Run it at **00:00 UTC, which is 07:00 in Bangkok: a morning harvest.** Members wake up to fruit and
    a push notification. Every other bucket on the live site is UTC, so this also settles handoff
    question 4.
- **B. Live accrual.** Use this only if the client means "the second someone buys a membership".
  - Keep a global reward-per-unit accumulator (the standard staking-contract pattern). Each purchase
    bumps one number.
  - Members' pending fruit settles into their balance on their next read, or on a sweep.
  - It is more complex, and the fruit-per-day visual has to group payouts by day anyway.

### Fair shares

- Within a pool, each stake's weight is `amount × hours staked in the period`. A stake planted at 18:00
  earns a quarter-day share, so nobody can snipe the payout.
- **The pool only pays out what came in.** Principal is never used to pay fruit, so the garden can
  never be insolvent by design. Fruit can be zero on a day with no Run revenue, and the tree simply
  shows no new fruit.

### The yield problem, and a reservoir

The yield is whatever the pool is, divided by what is staked. It will swing hard:
- **Early on:** a few OTC investors share the whole pool, so the yield is very high.
- **Later:** more stakes, so the yield falls.
- **When Run sales drop:** the yield drops with them.

For example, take 3,000 USDT of Run revenue in a day, a 5% ratio and a 40% Cherry split. That is
60 USDT a day for Cherry. If 40,000 USDT is staked, a 1,000 USDT Cherry earns 1.50 USDT that day. That is
about 55% a year **if it lasted**, and it will not stay constant.

Recommendations:
- **Never show a promised APR.** Show "last 30 days" realised figures only, labelled variable.
- **Optional cap per pool:** an annualised yield ceiling (a setting). Rain above the cap goes into a
  **reservoir** (a water tank in the garden scene) that tops up days with little rain. This smooths
  the yield, which investors like. Nothing is ever lost, and the reservoir balance is visible in the
  back office.

## 7. Fruit: instant payouts that still feel like a harvest

- **One fruit per payout.** The fruit appears ripe on the tree at harvest time, and the money is
  already in the balance.
- **Tapping a fruit** "picks" it and opens a receipt: _"1.52 USDT · 19 Nov harvest · already in your
  balance ✓"_. The receipt always says the money is already there. Picking is a ceremony, never a
  claim, so no fruit can be forgotten or lost.
- **Fruit size** is small, medium or large relative to that stake's own 30-day average. Every member,
  small or large, sees a tree with expressive fruit. Exact amounts are always on the receipt.
- **The tree holds the last 14 fruit.** Older ones roll into the **harvest basket** at the foot of the
  tree, which shows the totals: _"63 fruit · 92.10 USDT"_. The basket is the payout history.
- **Blossoms between harvests:** through the day, blossoms open as today's rain comes in. They show the
  community pool filling (rain intensity compared with the 7-day average), never the member's amount,
  so nothing is promised.
- **A young tree that is too small to bear** puts its fruit in the basket beside it. Payouts start on
  day one. Growth never delays money.

## 8. What the tree's look means

- **Growth stage comes from the stake's age:** Seed (day 0) → Sprout (1–6) → Sapling (7–29) → Young
  (30–89) → Mature (90–179) → Grand (180+).
  - This is the "watch it grow" retention hook.
  - It costs nothing, because it is just time.
- **Amount:** shown on a **wooden name plaque** with tiers (a bronze, silver or gold plaque border by
  amount band), not by tree size.
  - _Alternative:_ a bigger planter by amount band.
  - Either way, keep small holders' trees looking healthy and beautiful.
- **Lock progress** is a subtle ring or vine on the plaque that fills towards the unlock date.
- **Season** follows the real calendar, using the existing palette system. Cherry blossoms in
  December–February, the same months the wild Himalayan cherry blooms on Thailand's northern
  mountains. Mango fruits big in April–June, mango season.

## 9. Daily activities, collectibles and cosmetics (play layer)

### Daily activities (30–90 seconds each; any number per day, no money)

| Activity | Mechanic | Earns |
|---|---|---|
| **Morning dew** | Tap to water each tree after the 07:00 harvest | Streak; streak milestones unlock pots and fences |
| **Butterfly catch** | Butterflies cross the scene; tap to catch | Journal entries (real Thai species, a set to complete) |
| **Sort the waste** | Existing compost minigame | Compost-themed decorations |
| **Mulch** / **Clear the haze** | Existing minigames | Seasonal items |
| **Find the gecko** | A tokay gecko hides somewhere in today's scene | A rare collectible; the hiding spot changes daily |
| **Visit a friend** (later) | Leave a ribbon on a team member's tree | Both get a petal; drives social visits |

- **Weekly community goal**, reusing the quests maths. For example: "The community catches 5,000
  butterflies this week". Everyone who took part unlocks that week's decoration.
- **A garden companion.** A cat that wanders the garden, reacts to taps and wears unlockable outfits.
  _A nod to NekoBite, and a cheap source of delight._

### The Garden Journal

The collection book: butterflies, birds, leaves, seasonal items, and the signposts of withdrawn trees.
- Completing a page unlocks a cosmetic.
- It is the long-term goal for players who are not investors.

### Cosmetics

- **Pots and planters**, ground (lawn, stone path, paddy edge), fences, lanterns, wind chimes.
- **Backdrops:** a northern mountain, a beach, a city rooftop.
- **Weather effects**, plaque styles, basket styles, cat outfits.
- **Seasonal event sets:** Songkran (April, a water festival, which fits watering), mango season,
  Loy Krathong (November lanterns), and the cherry blossom season.
- **Launch rule:** cosmetics are **earned, not sold.** Selling them for stars later is possible. Avoid
  paid random boxes entirely, because they are gambling-adjacent next to a money product.

## 10. Screens

| Screen | Content |
|---|---|
| **Garden (tab)** | Orchard overview: all trees and the rain/reservoir indicator. Swipe into one tree per page. A toggle for **Garden view / Statement view** |
| **Tree page** | The scene with its fruit, plaque and basket. Principal, unlock date, last-30-days rewards, total earned. Today's activities |
| **Statement view** | For investors: a table of stakes, payouts per day, totals, realised yield over the last 30 days, and CSV/PDF export |
| **Fruit receipt** | A sheet: amount, date, pool, "already in your balance" |
| **Plant a Cherry** | Amount, lock menu, a clear "variable rewards, not guaranteed" line, confirm |
| **Withdraw stake** | Available after the lock ends; cooldown or penalty shown if the owner chooses either |
| **Activities** | The shared minigame shell (already built), with collectible rewards |
| **Journal and Decorate** | Collection pages, and an editor to place cosmetics |

Mango has no "plant" screen for members at launch, only an empty state: _"Mango trees are planted by
the ALLI team for ALLI holders. Contact us."_

## 11. Back office

- **Garden settings** (a page like `pageQuests`):
  - garden ratio
  - the Mango/Cherry split
  - the revenue base (gross or net)
  - the distribution time
  - an optional cap per pool
  - Cherry: on/off, minimum stake, lock menu
  - early withdrawal rule
  - each pool's on/off switch
- **Plant a Mango:** form plus approval queue (maker-checker), and a list of stakes with their OTC
  references.
- **Pools:** today's inflow, the reservoir, the last distributions, and a dry run that shows what
  tomorrow would pay at the current numbers.
- **Member detail:** their stakes, payouts and withdrawals.
- **Permissions:**
  - `garden.plant`
  - `garden.approve`
  - `garden.settings` (a commission-level permission, since it moves money)

## 12. Data sketch (ALLIAPP-Current, migrations 014+)

**Money layer**
```
garden_stakes          id, user_id, tree ENUM('mango','cherry'), principal (DECIMAL as base units),
                       status ENUM('pending_approval','active','unlocking','withdrawn'),
                       planted_at, lock_until, source ENUM('staff_otc','self'), otc_ref,
                       planted_by, approved_by, settings_version
garden_stake_entries   signed history per stake (planted, withdrawn, penalty), total after
garden_pool_inflows    purchase_id, pool, amount, ratio, settings_version
garden_distributions   id, pool, period_start, period_end, inflow, from_reservoir, to_reservoir,
                       paid, total_weight, settings_version
garden_payouts         distribution_id, stake_id, user_id, amount → one ledger_entries row (USDT)
                       or alli_entries row (ALLI) in the same transaction
```

**Play layer** (no money columns)
```
garden_activity_plays  user_id, activity, day, result (win/lose only, as today)
garden_collectibles    user_id, item, count
garden_cosmetics       user_id, item, unlocked_at;  garden_layout  user_id, tree_id, slots JSON
```

**Invariants carried over from the live site:**
- **USDT moves only through `ledger.post`**, and ALLI only with an `alli_entries` row.
- **Every change locks the member's row**, and takes an idempotency key.
- **A distribution is one transaction:** `paid + to_reservoir = inflow + from_reservoir`, checked in a
  test, in the same way "ledger matches balances" is checked today.
- **Settings:** each new key needs both a `SETTING_DEFAULTS` entry and a line in `validateSettings`.

## 13. Risks to settle before building

1. **Legal and regulatory.** An OTC token sale, plus a staking product, plus rewards funded by other
   members' membership purchases, is the kind of combination regulators look at closely (in Thailand,
   the SEC's digital-asset rules).
   - Get a legal opinion on the structure and the wording before launch.
   - Design choices that help:
     - variable, unpromised rewards
     - no APR advertised
     - principal never used for rewards
     - the play layer separate from money
2. **Referral commission on stakes.** `docs/referral-programs.md` plans 20/5/5% Garden commission on
   seed purchases. On a stake, that commission would come out of **principal that must be returned.**
   Recommend **no commission on stakes.** If the client wants a team incentive, take it from the pool,
   and note that "commission on your team's yield" raises the regulatory risk further.
3. **Sustainability.** Fruit depends on Run sales. If Run slows, fruit shrinks. The pro-rata pool
   makes that safe, because it can never overpay, but investors must understand it. The Statement
   view and the receipt copy have to be honest about it.
4. **Where OTC ALLI lives.** The stake is a promise to return ALLI. Is it in a client-held wallet? Is
   it reconciled? Withdrawal to the chain needs the ALLI payout pipeline, which is not built.
5. **Skia on the web is still unproven** (handoff, "Deliberately not built"). The live site is
   web-only until the store release. See the visual decision in section 14.

## 14. Visual direction (not 8-bit)

### Constraints from the handoff

- **The art license must allow use in a crypto/blockchain product.** The best-matching pack found
  earlier (Seliel's Growable Trees) does not.
- **The web build serves image files publicly.** Some licenses require assets to be protected from
  extraction, so check that clause too.
- **We need specific things no generic pack has:** mango and cherry trees in 6 growth stages, with
  fruit slots, blossoms, seasons and cosmetic slots.

### Four directions

| # | Direction | Feels like | Production | Fit |
|---|---|---|---|---|
| **1** | **Cozy diorama** (recommended): soft rounded shapes, gentle gradients and rim light, a small floating garden island per tree | A premium casual mobile game: calm, polished, "this holds my money safely" | A commissioned illustrator draws it in vector, then it is animated in **Rive** (or drawn with Skia) | Best for investors **and** players |
| 2 | **Flat gradient vector:** clean shapes, two-tone leaves, lots of negative space | Modern fintech meets nature | **In-house:** restyle the existing procedural Skia scene. No purchase | Fastest and cheapest; less "wow" |
| 3 | **Hand-painted storybook:** gouache or watercolour texture, layered PNG with parallax | Warm, artisanal, picture-book | Commissioned painter, layered PNGs, sway in Skia/Reanimated | Beautiful, but heavier files and harder to animate fruit |
| 4 | **Low-poly 3D**, rendered to 2D | Crisp, game-like, a little generic | **Free CC0 models** (Kenney, Quaternius), adapted in Blender and rendered as sprites | CC0 has no license risk. Good for a prototype now |

### Recommendation: Direction 1, built in Rive

- **One `.riv` file per tree**, with a state machine that the app drives using plain numbers:
  `stage` 0–5, `fruitCount`, `fruitSize[]`, `season`, `blossom` 0–1, `rain` 0–1, `pot`/`plaque`
  cosmetic slots, and a `tapped` trigger.
  - Swaying, picking and rain animations are authored by an artist, not coded.
  - Files are small and crisp at any size.
  - The same file runs on React Native and the web.
- **Decision for the owner:** this replaces part of the "Skia, not Unity and not a WebView" decision.
  - Rive is not Unity or a WebView, but it would replace the procedural Skia tree.
  - It would also make the CanvasKit-on-web work unnecessary for the trees. Rive's web runtime brings
    its own wasm.
  - Minigames can stay in Skia.
  - _Spike first:_ one Rive tree in the Expo web build and on a phone, before committing.
- **Commission, don't buy.** The client then owns the IP outright, which also settles the blockchain
  licensing question. Brief the artist with:
  - 2 trees × 6 stages
  - fruit in 3 sizes
  - blossoms and 4 seasons
  - the basket, plaque and water tank
  - the cat companion
  - about 20 launch cosmetics
- **Placeholders until then:** Direction 2 (the restyled Skia scene) or Direction 4 (CC0 low-poly).
  Neither has license risk.
- **Brand fit.** The app is dark with green `#3FBE7A`. Keep the garden as the one bright "window
  outdoors", as `scene/palette.ts` already intends. Use warm morning light for harvest time and the
  brand green in the UI chrome around it, not in the leaves.

**AI-generated art:** good for mood boards and briefing an artist. Risky as final art, because of
consistency across the 12 tree states and the uncertain ownership of the output.

## 15. Open questions for the owner and client

1. **Cherry:** self-serve at the first launch, or staff-only like Mango?
2. **Mango fruit currency:** ALLI into `alli_balance` (recommended), or USDT? If ALLI, at the
   `alliPriceUsdt` swap price on the payout day?
3. **The garden ratio:** taken from gross Run revenue or net of referral commission? The starting
   ratio? The Mango/Cherry split?
4. **"Instant":** is a daily automatic drop at 07:00 Bangkok acceptable (option A)? Or must it pay the
   moment a purchase happens (option B)?
5. **Locks:** the Cherry lock menu, early withdrawal (no, or with a penalty), and a cooldown?
6. **Minimum stake** and any maximum per member?
7. **A cap or reservoir on yield:** wanted? At what level?
8. **Referral commission on stakes:** confirm none (recommended)?
9. **OTC custody:** where the staked ALLI is held, and who reconciles it?
10. **Legal review:** who handles it, and before which phase?
11. **Visual direction and budget:** Direction 1 with a commissioned artist, or start with 2 or 4?

## 16. Phasing

| Phase | Ships | Depends on |
|---|---|---|
| **0: decide** | Answers to section 15, legal opinion, art brief, Rive spike | — |
| **1: Mango for investors** | Staff planting with approval, the Mango pool, the daily drop, fruit and basket, Statement view, back office. Placeholder art acceptable | Answers 2, 3, 4, 9; legal |
| **2: Cherry and play** | Self-serve Cherry, locks and withdrawals, daily activities, the Journal, first cosmetics, final art | Answers 1, 5, 6; art |
| **3: Community** | Friend visits, the weekly community goal, seasonal events, self-serve Mango, sending ALLI on-chain | ALLI payout pipeline |

Every phase ships on **both** the app and the live web app. The web goes first until the store release.

## 17. On the web app

The web-specific design is in ALLIAPP-Current `docs/garden-design.md`, section 2. In short:
- **Trees use a wasm runtime**, loaded only when the Garden opens. If it fails, still images per growth
  stage are shown, never words.
- **No push notifications on the web.** Instead, a harvest moment on the first visit after 07:00, plus an
  optional daily email.
- **The scene stays phone-width.** The Statement view widens into a table on laptops.
- **`/demo/` gets a sample orchard** for investor pitches.
- **`/classic` only links to the Garden.**
