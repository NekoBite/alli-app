# Garden v2: staking that grows fruit (design)

_2026-11-19. Nothing here is built yet. This file:_
- _Replaces the game economy in `docs/handoff/garden.md`, but keeps much of the technical groundwork
  (see section 2)._
- _Has the owner's answers of 19 Nov (two rounds), in section 15. The questions still open, and the
  ones to put to the client, are listed there too._

_**Both surfaces.** This design is for the app **and** the live web app (allirun.allicoin.io, which
serves this app's web build). Because the store release waits for DUNS, the web gets it first. How it
lands on the web app, the server and the back office is in **NekoBite/ALLIAPP-Current
`docs/garden-design.md`**._

## 1. The idea in one paragraph

The Garden is **ALLI's staking feature, presented as an orchard**. Each tree is one stake, bought at a
price staff set:
- A **Mango** costs **100 USDT worth of ALLI** and holds that ALLI. Staff plant it for OTC investors.
- A **Cherry** costs **100 USDT**. Members plant it themselves from their USDT balance.

Both trees pay in **USDT**. Every time someone buys something in ALLI Run, part of the profit, after
referral commission, goes to the tree owners **at that moment**. That share is set by staff and can be
changed at any time. On each tree it hangs as **fruit whose amount is hidden**. The member **picks** a
fruit to reveal the amount, and it is added to their USDT balance.

When the lock ends, a member who wants out **sells the tree back to ALLI** and is paid **in ALLI**:
- a Mango returns exactly the ALLI it holds
- a Cherry returns ALLI worth the USDT paid for it

Daily garden activities are for fun only. They earn **collectibles and cosmetics**, and never change a
balance, a stake or a reward.

> Every run in ALLI Run brings rain to the Garden. The rain becomes fruit, and the fruit is yours to pick.

## 2. What changes from the current Garden design

| Current design (handoff) | Garden v2 | Why |
|---|---|---|
| A seed is **bought**: the price is spent | A tree is a **stake** at a fixed, staff-set price (100 USDT today). Its value comes back, in ALLI, when the tree is sold back after its lock | Owner: staking feature |
| Water, sun and soil meters; rewards need care | **No care meters affect money.** Care is cosmetic | Investors cannot lose rewards for not tapping |
| Trees wilt, die, retire after 30 days | **Trees never die.** They live until sold back | A stake cannot die |
| Rewards in stars, fractions vs. whole-star columns | Rewards in **USDT** for both trees, through the ledger | Owner. Removes open questions 2 and 3 of the handoff |
| Stars per day are fixed per seed | Reward = **share of each Run sale's profit**, split by what each tree cost | Owner: paid from Run profit, the share adjusted freely by staff |
| A nightly payout | **At the moment of each Run sale** | Client: instant |
| Sparkles you must tap to collect | **Fruit with a hidden amount; picking reveals it and adds it to the balance** | Owner: the member takes an action to receive it |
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
│ stakes · pool accumulators · Run inflows · picks · sell-backs                        │
│ ledger.post (USDT) · alli_entries (ALLI) · row locks · idempotency keys              │
└──────────────────────────────────────────────────────────────────────────────────────┘
                    ▲ reads only (to draw trees and fruit)
┌──────────────────────── PLAY LAYER (fun, low stakes) ────────────────────────────────┐
│ daily activities · collectibles · Garden Journal · cosmetics · streaks · friend visits│
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **Nothing in the play layer can write to the money layer.** No activity, streak, cosmetic or
  collectible changes a stake, a reward share or a fruit.
- **Picking is a money action**, not a play action.
  - It moves money the member already owns from the tree to their balance.
  - It cannot change how much they own.
  - A member who picks today and one who picks next month get the same total.
- **Cosmetics never look like yield.** Nothing that makes the tree look more productive is sold or won.
  That rules out a "golden mango" skin, extra fruit sprites, and a bigger canopy than the stake earns.
- **Why it matters:**
  - Anti-cheat stays simple. A cheated minigame gains a butterfly, not money.
  - The investor-facing numbers stay clean.
  - Nobody can argue that rewards depend on effort, which matters for how the product is described
    (see section 13).

## 4. The trees

| | Mango 🥭 | Cherry 🍒 |
|---|---|---|
| Price per tree (staff-set) | **100 USDT worth of ALLI**, in ALLI at the ALLI price on the day it is planted | **100 USDT** |
| Launch access | **Planted by staff only**, for OTC investors | **Members plant it themselves**, paid from their USDT balance |
| What the tree holds | The ALLI paid for it (custodied by the client, off-chain at first) | The 100 USDT paid for it, debited through `ledger.post` |
| Fruit paid in | **USDT** | **USDT** |
| Reward pool | Mango pool | Cherry pool |
| Lock | Set per planting by staff (OTC terms) | Chosen from a menu when planting (settings; to be decided) |
| Selling it back after the lock | **Exactly the ALLI it holds**, to the in-app ALLI balance | **ALLI worth the USDT paid**, at the ALLI price on the day of the sale, to the in-app ALLI balance |
| Look | Golden-orange fruit, broad dark-green canopy | Pink blossom season, then deep red cherries |

- **Each tree records the price it was bought at** (its value in USDT) and what it holds (ALLI or USDT).
  - When staff change a price, only trees planted afterwards cost the new price.
  - Trees already in the ground keep their own terms.
- **Shares follow the price paid.** Inside a pool, each tree's share of a sale is its value in USDT,
  divided by the value of every tree in the pool.
  - At today's prices, every tree in a pool gets an equal share.
  - A later price change weighs new trees by what they cost. A tree bought for 200 USDT earns twice what a
    100 USDT tree earns.
  - Because the value is fixed at planting, a later move in the ALLI price never changes anyone's share.
- **Two pools, Mango and Cherry**, each with its own share of the rain. The split between them is a staff
  setting.
  - The starting split is a question for the client (section 15).
  - Since every tree now has a value in USDT, one shared pool would also work, if the client prefers
    Mangos and Cherries to earn alike.
- **A member can own many trees.** An investor with 10,000 USDT of ALLI holds **100 Mangos**.
  - The orchard view shows each planting as **one grove** (e.g. "Mango grove · 100 trees · unlocks
    1 Jun"), with one page per grove rather than one per tree.
  - Fruit, picking and selling work per grove, as they would per tree.

## 5. A tree's life

### Mango (staff-planted)

1. The investor buys ALLI from the client OTC, outside the app.
2. In the back office, staff open Garden, then **Plant Mangos for a member**, and enter:
   - the member
   - the **number of trees**
     - The form shows the ALLI this holds: trees × Mango price ÷ the ALLI price today.
     - For example, 100 trees × 100 USDT at 0.05 USDT per ALLI = 200,000 ALLI.
   - the lock end date
   - the OTC reference (deal number or payment reference)
   - a staff-only reason, and an optional note the member sees
3. _Recommended:_ **maker-checker**. A second staff member approves before the tree exists, because this
   creates a position worth real money. All of it is audited and idempotent.
4. The member gets a notification: "A Mango tree was planted for you". Their first visit plays a short
   planting moment.
5. The tree shares in every Run sale from the moment it is approved.

### Cherry (self-serve from launch)

1. The member opens **Plant Cherries** and chooses:
   - how many trees, at 100 USDT each
   - a lock from the menu
2. They confirm. One transaction, with an `Idempotency-Key`:
   - the debit through `ledger.post`
   - the stake and its history row
   - the pool's total
3. The tree shares in every Run sale from that moment.

### Selling the tree back (both trees)

- **Before the lock ends, there is no way out.** The tree page shows the unlock date and a progress
  vine; it has no sell button.
- **After the lock ends**, **Sell trees** appears. ALLI buys the tree back **in ALLI**, credited to
  the member's in-app ALLI balance (`alli_balance`, with an `alli_entries` row):
  - **Mango:** exactly the ALLI it holds, whatever the ALLI price has done since.
  - **Cherry:** ALLI worth the USDT paid for it, at **the ALLI price on the day of the sale**. That is the
    staff-set `alliPriceUsdt`, the price the star swap uses. For example, 100 USDT at 0.05 USDT per ALLI
    is 2,000 ALLI.
  - The sale is refused while no ALLI price is set (`alliPriceUsdt` = 0).
  - _To confirm (section 15):_ the price on the day of the sale, as above, or the price on the day the
    tree was planted.
- **The ALLI stays in the app** until sending ALLI on-chain is built, the same as swapped ALLI today.
- **Every unpicked fruit is picked automatically** in the same transaction, and shown on the sale
  receipt. A member never loses fruit by selling.
- **The tree stops sharing in Run sales** the moment it is sold.
- **In the garden**, the tree is dug up and carried away. It leaves a small signpost in the Garden
  Journal ("Cherry #2, 182 days, 640 fruit"). Cosmetics stay with the member.
- **For investors**, the buttons say plain words ("Sell 10 trees · returns 20,000 ALLI"). The metaphor is
  the decoration, not the label.

## 6. Where the fruit comes from: rain at every Run sale

```
A member buys a membership or extra runs in ALLI Run
        │  price − referral commission paid on that sale  =  Run profit on the sale
        │  × garden share  (staff setting, freely adjustable 0–100%)
        ▼
   Rain  ──── × split (staff setting, e.g. 60/40) ────►  Mango pool          Cherry pool
                                                            │                    │
                 at that moment, shared by every tree in the pool, by the price it was bought at
                                                            ▼                    ▼
                                             fruit grows on every Mango   fruit grows on every Cherry
                                                      (amount hidden until picked)
```

### Funding

- **The base is profit after referral commission:** the sale price minus the commission actually paid
  on that sale. Sponsors with a lapsed membership are skipped and their share stays with the platform,
  so that share counts as profit.
- **The payout ratio is adjustable by staff at any time** (owner's decision). It has two settings:
  - **the garden share:** 0 to 100% of that profit
  - **the Mango/Cherry split** of the share
- The share is a percentage of profit, so the garden can never pay out more than a sale earned.
- **Both are versioned settings** with an audit trail. Each sale records the settings version it used,
  so a later change never rewrites what trees already received.
- The starting values are for the client to decide (section 15).

### "Instant": shared at the moment of the sale

- The garden's part of a sale is booked **inside the sale's own transaction**. If the sale fails, no
  rain is booked. If it succeeds, the rain belongs to the tree owners from that instant.
- **How, without slowing every purchase down:**
  - Each pool keeps one running number: _USDT earned per USDT of tree value, since the beginning_.
  - A sale adds `its rain ÷ the value of every tree in the pool` to that number, and records one inflow
    row (the sale, its rain, and the number after it).
  - That is one row update, whether 10 trees or 10,000 share it. Nothing is written per tree.
- **Each tree (or grove) knows what it has earned** from that number, without a scan:
  `value × (running number now − running number when it was last picked)`.
  - A tree planted at 18:00 only shares the sales after 18:00, so nobody can snipe a sale.
  - This is the standard pattern staking contracts use for the same problem.
- **A pool with no trees** (e.g. Mango before the first planting): its rain **stays with the platform**
  (owner's decision). Nothing is booked for that pool.
- **The rain is never taken from principal.** The garden cannot owe more than Run actually earned.
  On a day without Run sales, no fruit grows, and the tree is simply as it was.

### The yield will swing

The yield is the rain, divided by what is staked. It will swing hard:
- **Early on:** a few investors share all the rain, so the yield is very high.
- **Later:** more trees, so the yield falls.
- **When Run sales drop:** the yield drops with them.

For example, take 3,000 USDT of Run profit in a day, a 10% garden share and a 40% Cherry split. That is
120 USDT a day for Cherry. If 400 Cherries are planted, each one earns 0.30 USDT that day. On a
100 USDT tree, that is about 110% a year **if it lasted**, and it will not stay constant.

Recommendations:
- **Never show a promised yearly %.** Show "last 30 days" figures from picked fruit only, labelled
  variable.
- **Optional cap per pool:** a yearly-yield ceiling (a setting). Rain above it goes into a **reservoir**
  (a water tank in the scene) that tops up quiet days. Staff can see the reservoir.

## 7. Fruit: hidden until picked

### How fruit grows

- **Every Run sale makes the fruit on every tree in the pool grow.** The member sees rain arriving
  through the day as fruit swelling and ripening. That is the visible form of "every USDT paid into Run
  goes to the tree owners".
- **A fruit ripens once it holds at least a minimum** (a setting, e.g. 0.10 USDT). Then a new green fruit
  starts. Without a minimum, a sale worth 0.0004 USDT to a small tree would be a fruit that reveals
  "+0.0004 USDT", which feels worse than none. With the setting at 0, every sale is its own fruit.
  - A ripe fruit holds **the sales that filled it**, so amounts vary from fruit to fruit and each pick is
    a small surprise. It is a surprise about the member's own money, not a lottery.
- **The tree shows up to 14 ripe fruit.** More than that hang as **bunches**, and a bunch is picked in
  one go. A member away for a month still sees a full tree, not a thousand sprites.

### Picking

1. The member taps a ripe fruit.
2. The fruit drops into the basket, and the amount is revealed: _"+0.37 USDT added to your balance"_.
3. The USDT balance updates.
- **The money moves on the pick**, through `ledger.post`, one row per pick, with an `Idempotency-Key`.
- **Which sales a pick takes is decided by the server, oldest first.** The amounts are hidden, so this
  is invisible to the member. It keeps the books exact.
- **Green, unripe fruit cannot be picked** until it ripens, or until the tree is sold, which picks
  everything.
- **Fruit never rots and never expires.** It belonged to the member from the moment of the sale.
  Selling the tree picks it all.
- _Suggestion:_ **Pick all**, by holding the basket. One action for an investor with ten trees, and still
  an action.

### What is hidden, and what is not

- **Hidden:**
  - the amount on any unpicked fruit
  - the total on the tree
- **Shown:**
  - how many fruit are ripe
  - everything picked: the basket, the Statement view and the history
- **The server keeps the hidden amounts on the server.** The app gets ripe-fruit counts and a growth
  fraction, never unpicked amounts, so they cannot be read from the browser's network tab either.
- **The books always know the exact unpicked total per member.** It is money owed to them, and the
  back office shows it as such (section 11).

### Smaller touches

- **Blossoms and rain.** Rain falls in the scene while sales are coming in. Its intensity is today's
  community rain compared with the 7-day average, never the member's amount.
- **A young tree that is too small to bear** puts its ripe fruit in a basket beside it. Rewards start on
  day one. Growth never delays money.

## 8. What the tree's look means

- **Growth stage comes from the stake's age:** Seed (day 0) → Sprout (1–6) → Sapling (7–29) → Young
  (30–89) → Mature (90–179) → Grand (180+).
  - This is the "watch it grow" retention hook.
  - It costs nothing, because it is just time.
- **Grove size:** the number of trees is shown on a **wooden name plaque**, with tiers (a bronze, silver
  or gold border by count). It is not shown by tree size. A one-tree member's tree looks just as healthy
  and beautiful as an investor's grove.
  - _Option:_ a grove scene draws a few more trees in the background as the count grows, capped so it
    never gets crowded.
- **Lock progress** is a vine on the plaque that grows towards the unlock date, then flowers when the
  tree can be sold back.
- **Season** follows the real calendar, using the existing palette system. Cherry blossoms in
  December–February, the same months the wild Himalayan cherry blooms on Thailand's northern
  mountains. Mango fruits big in April–June, mango season.

## 9. Daily activities, collectibles and cosmetics (play layer)

### Daily activities (30–90 seconds each; any number per day, no money)

| Activity | Mechanic | Earns |
|---|---|---|
| **Morning dew** | Tap to water each tree once a day | Streak; streak milestones unlock pots and fences |
| **Butterfly catch** | Butterflies cross the scene; tap to catch | Journal entries (real Thai species, a set to complete) |
| **Sort the waste** | Existing compost minigame | Compost-themed decorations |
| **Mulch** / **Clear the haze** | Existing minigames | Seasonal items |
| **Find the gecko** | A tokay gecko hides somewhere in today's scene | A rare collectible; the hiding spot changes daily |
| **Visit a friend** (later) | Leave a ribbon on a team member's tree | Both get a petal; drives social visits |

- **Weekly community goal**, reusing the quests maths. For example: "The community catches 5,000
  butterflies this week". Everyone who took part unlocks that week's decoration.
- **A garden companion.** A cat that wanders the garden, reacts to taps and wears unlockable outfits.
  _A nod to NekoBite._

### The Garden Journal

The collection book: butterflies, birds, leaves, seasonal items, and the signposts of trees sold back.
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
| **Garden (tab)** | Orchard overview: all groves, ripe-fruit counts, the rain indicator. Swipe into one grove (one planting) per page. A toggle for **Garden view / Statement view** |
| **Grove page** | The scene with ripe and growing fruit, the plaque (tree count and type), the lock vine and the basket. What the grove holds (ALLI for Mango, USDT paid for Cherry), unlock date, picked in the last 30 days, total picked. Today's activities |
| **Pick reveal** | The fruit drops, the amount appears, and a line says the balance went up |
| **Statement view** | For investors: a table of trees, picks per day, totals, the last-30-days figure from picked fruit, and CSV/PDF export. Unpicked fruit appear as a count |
| **Plant Cherries** | Number of trees × 100 USDT, lock menu, the USDT balance. Three clear lines: rewards vary and are not guaranteed; the money is locked until the date shown; selling back pays **ALLI** worth the USDT paid, at the ALLI price on the day of the sale. Confirm |
| **Sell trees** | Only after the lock ends. It shows the ALLI returned (and for Cherry, the ALLI price used) and the fruit that will be picked with it. Confirm, then a receipt |
| **Activities** | The shared minigame shell (already built), with collectible rewards |
| **Journal and Decorate** | Collection pages, and an editor to place cosmetics |

Mango has no "plant" screen for members, only an empty state: _"Mango trees are planted by the ALLI
team for ALLI holders. Contact us."_

## 11. Back office

- **Garden settings** (a page like `pageQuests`):
  - **the payout ratio:** the garden share (0–100% of Run profit) and the Mango/Cherry split
  - **tree prices** in USDT (Mango 100, Cherry 100 at launch). A Mango's ALLI amount follows from the
    existing ALLI price (`alliPriceUsdt`)
  - the minimum fruit value
  - Cherry: on/off, lock menu, any maximum per member
  - an optional cap per pool
  - each pool's on/off switch
- **Plant Mangos:** form (member, number of trees, lock, OTC reference) plus an approval queue
  (maker-checker), and a list of groves with their OTC references.
- **Pools:**
  - today's rain
  - the running total
  - what is staked
  - **unpicked fruit owed to members** (a liability)
  - the reservoir, if a cap is on
  - a dry run: what a 25 USDT membership sale would add to each pool right now
- **Member detail:** their trees, picks, unpicked total (staff can see it, members can't), and sales.
- **Permissions:**
  - `garden.plant`
  - `garden.approve`
  - `garden.settings` (a commission-level permission, since it moves money)

## 12. Data sketch (ALLIAPP-Current, migrations 014+)

**Money layer**
```
garden_pools           pool ENUM('mango','cherry'), total_value (USDT), acc_per_unit (high precision),
                       reservoir, updated_at
garden_stakes          one row per grove (a planting of N trees):
                       id, user_id, tree ENUM('mango','cherry'), trees, price_per_tree (USDT),
                       value (= trees × price, the weight), alli_held (Mango) / usdt_paid (Cherry),
                       alli_price_at_plant, status ENUM('pending_approval','active','sold'),
                       planted_at, lock_until, source ENUM('staff_otc','self'), otc_ref,
                       acc_at_last_pick, last_inflow_picked, planted_by, approved_by, settings_version
garden_stake_entries   signed history per grove (planted, sold), total after
garden_inflows         id, pool, purchase_id, profit, rain, acc_after, settings_version
                       (UNIQUE purchase_id, pool)
garden_picks           id, stake_id, user_id, from_inflow, to_inflow, amount, ledger_entry_id
garden_sales           stake_id, alli_returned, alli_price_used (Cherry), fruit_picked, alli_entry_id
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
- **Locks are always taken in the same order:** the member, then the pool.
- **Rain is booked in the sale's transaction.**
- **Conservation, checked in tests:** for every pool,
  `rain booked = picked + unpicked owed + rounding dust + reservoir`. This is checked in the same way
  "ledger matches balances" is checked today.
- **Settings:** each new key needs both a `SETTING_DEFAULTS` entry and a line in `validateSettings`.

No nightly job is needed: rain is shared at the moment of the sale, and fruit is worked out when it is
read.

## 13. Risks to settle before launch

1. **Legal and regulatory.** An OTC token sale, plus a staking product, plus rewards funded by other
   members' membership purchases, is the kind of combination regulators look at closely (in Thailand,
   the SEC's digital-asset rules).
   - Get a legal opinion on the structure and the wording before launch.
   - Design choices that help:
     - variable, unpromised rewards
     - no yearly % advertised
     - principal never used for rewards
     - the play layer separate from money
2. **Referral commission on stakes.** `docs/referral-programs.md` plans 20/5/5% Garden commission on
   seed purchases. On a stake, that commission would come out of **principal that must be returned.**
   Recommend **no commission on Cherry plantings.** If the client wants a team incentive, take it from
   the rain, and note that "commission on your team's yield" raises the regulatory risk further.
3. **Sustainability.** Fruit depends on Run sales. If Run slows, fruit shrinks. The pool can never
   overpay, so that is safe, but members must understand it. The Plant screen and the Statement view
   have to be honest about it.
4. **Unpicked fruit is a liability.** It is owed to members even if they never come back. The back
   office has to show it, and the client's books have to carry it.
5. **Where OTC ALLI lives.** A Mango is a promise to buy the tree back. Is the ALLI in a client-held
   wallet? Is it reconciled?
6. **Cherry holders get ALLI back, not USDT.** They pay 100 USDT and, when they sell back, receive ALLI
   worth 100 USDT at the price on that day. What that ALLI is then worth depends on ALLI.
   - **That price is set by staff** (`alliPriceUsdt`), so the client decides how much ALLI every Cherry
     sale pays. The members have to trust that price.
   - Show the price used on every sale receipt, and keep its history visible (it is already a
     versioned setting).
   - Say plainly on the Plant screen that selling back pays ALLI.
   - **The ALLI cannot leave the app** until on-chain sending is built.
   - **On the client's books**, the 100 USDT stays with the platform, and what it owes is ALLI.
7. **The web tree loads slowly.** The spike (section 14) proved Skia works on the web, but CanvasKit
   takes 18 s on a slow phone connection as served today. The fixes are compression or Rive.

## 14. Visual direction (not 8-bit)

### Constraints from the handoff

- **The art license must allow use in a crypto/blockchain product.** The best-matching pack found
  earlier (Seliel's Growable Trees) does not.
- **The web build serves image files publicly.** Some licenses require assets to be protected from
  extraction, so check that clause too.
- **We need specific things no generic pack has:** mango and cherry trees in 6 growth stages, with
  fruit that grows and ripens, blossoms, seasons and cosmetic slots.

### Four directions

| # | Direction | Feels like | Production | Fit |
|---|---|---|---|---|
| **1** | **Cozy diorama** (recommended): soft rounded shapes, gentle gradients and rim light, a small floating garden island per tree | A premium casual mobile game: calm, polished, "this holds my money safely" | A commissioned illustrator draws it in vector, then it is animated in **Rive** (or drawn with Skia) | Best for investors **and** players |
| 2 | **Flat gradient vector:** clean shapes, two-tone leaves, lots of negative space | Modern fintech meets nature | **In-house:** restyle the existing procedural Skia scene. No purchase | Fastest and cheapest; less "wow" |
| 3 | **Hand-painted storybook:** gouache or watercolour texture, layered PNG with parallax | Warm, artisanal, picture-book | Commissioned painter, layered PNGs, sway in Skia/Reanimated | Beautiful, but heavier files and harder to animate fruit |
| 4 | **Low-poly 3D**, rendered to 2D | Crisp, game-like, a little generic | **Free CC0 models** (Kenney, Quaternius), adapted in Blender and rendered as sprites | CC0 has no license risk. Good for a prototype now |

### Recommendation: Direction 1, built in Rive

- **One `.riv` file per tree**, with a state machine that the app drives using plain numbers:
  `stage` 0–5, `ripeFruit`, `growing` 0–1, `season`, `blossom` 0–1, `rain` 0–1, `pot`/`plaque` cosmetic
  slots, and `pick`/`tapped` triggers.
  - Swaying, picking and rain animations are authored by an artist, not coded.
  - Files are small and crisp at any size.
  - The same file runs on React Native and the web.
- **Decision for the owner:** this replaces part of the "Skia, not Unity and not a WebView" decision.
  - Rive is not Unity or a WebView, but it would replace the procedural Skia tree.
  - Minigames can stay in Skia.
- **The spike:**
  1. **Done, 19 Nov:** the **existing Skia tree** renders on the web build (CanvasKit). It draws,
     animates, swipes and takes taps on the web, falls back cleanly, and loads nothing behind the
     "Coming soon" cover.
     - The catch is size: CanvasKit is 8.1 MB, and **18 s** to first tree on a slow 4G connection as
       served today.
     - Rive's web runtime is about 9× smaller.
     - Details: ALLIAPP-Current `docs/garden-design.md`, "Web tree spike: results".
  2. Next: try a Rive tree once an artist's first file exists, before committing to Rive.
- **Commission, don't buy.** The client then owns the IP outright, which also settles the blockchain
  licensing question. Brief the artist with:
  - 2 trees × 6 stages
  - fruit growing, ripe and picked, in bunches
  - blossoms and 4 seasons
  - the basket, plaque, lock vine and water tank
  - the cat companion
  - about 20 launch cosmetics
- **Placeholders until then:** Direction 2 (the restyled Skia scene) or Direction 4 (CC0 low-poly).
  Neither has license risk.
- **Brand fit.** The app is dark with green `#3FBE7A`. Keep the garden as the one bright "window
  outdoors", as `scene/palette.ts` already intends. Use the brand green in the UI chrome around it, not
  in the leaves.

**AI-generated art:** good for mood boards and briefing an artist. Risky as final art, because of
consistency across the 12 tree states and the uncertain ownership of the output.

## 15. Decisions and open questions

### Decided by the owner, 19 Nov 2026

1. **Cherry is self-serve at launch**, paid from the member's USDT balance.
2. **Both Mango and Cherry pay their fruit in USDT.**
3. **The garden share is taken from Run profit after referral commission**, and staff can adjust it
   freely.
4. **"Instant" means at the moment of each Run sale.** The client promised the community that every
   USDT paid into Run goes to the tree owners automatically. The owner wants members to pick their
   reward: **the amount stays hidden on the tree until a fruit is picked, and then it is added to their
   account.**
5. **No withdrawal before the lock ends.** To get their money back, a member **sells the tree back to
   ALLI**.

### Decided by the owner, 19 Nov 2026 (second round)

6. **Selling back pays ALLI.**
   - A Mango returns exactly the ALLI it holds.
   - A Cherry returns ALLI worth the USDT paid for it.
7. **Trees have a price, and staff can change every tree's price.**
   - A Mango costs 100 USDT worth of ALLI, paid in ALLI.
   - A Cherry costs 100 USDT.
8. **A pool with no trees:** its rain stays with the platform.
9. **The payout ratio** (the garden share and the split) **is adjustable by staff.**

### To ask the client

- **The starting payout ratio:** the garden share (% of Run profit after referral commission) and the
  Mango/Cherry split. Or should the two trees share one pool?

### Still open

1. **Cherry sell-back price:** ALLI at the price on the day of the sale (as designed), or the price on
   the day the tree was planted?
2. **The lock menu for Cherry**, and any maximum number of trees per member.
3. **Minimum fruit value** before a fruit ripens. _Suggested:_ 0.10 USDT.
4. **A cap or reservoir on yield:** wanted? At what level?
5. **Referral commission on Cherry plantings:** confirm none (recommended).
6. **OTC custody:** where the staked ALLI is held, and who reconciles it.
7. **Legal review:** who handles it, and before which phase.
8. **Visual direction and budget:** Direction 1 with a commissioned artist, or start with 2 or 4?

## 16. Phasing

| Phase | Ships | Depends on |
|---|---|---|
| **0: decide** | The remaining answers, legal opinion, art brief, the web tree spike | — |
| **1: Launch** | Staff-planted Mangos with approval, self-serve Cherries, rain at every Run sale, fruit and picking, selling back in ALLI after the lock, the Statement view, back office. Placeholder art acceptable | The client's payout ratio; still-open questions 1–3 and 5–7 |
| **2: Play** | Daily activities, the Journal, first cosmetics, final art | Art |
| **3: Community** | Friend visits, the weekly community goal, seasonal events, self-serve Mango, sending ALLI on-chain | ALLI payout pipeline |

Every phase ships on **both** the app and the live web app. The web goes first until the store release.

## 17. On the web app

The web-specific design is in ALLIAPP-Current `docs/garden-design.md`, section 2. In short:
- **Trees use a wasm runtime**, loaded only when the Garden opens. If it fails, still images per growth
  stage are shown, never words.
- **No push notifications on the web.** Instead, a "your trees fruited" moment on the next visit, plus
  an optional daily email.
- **The scene stays phone-width.** The Statement view widens into a table on laptops.
- **`/demo/` gets a sample orchard** for investor pitches.
- **`/classic` only links to the Garden.**
