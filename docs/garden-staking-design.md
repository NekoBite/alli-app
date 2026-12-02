# Garden v2: staking that grows fruit (design)

_2026-11-19, updated 2 Dec 2026. **Section 0 is what is built** (five pools, paid at each sale, whitelists, collect all, the owner's dividend report); the rest is the earlier design, kept for the play layer, the art direction and the web notes, and its money model (sections 1 to 8, 11 to 13) is superseded. This file:_
- _Replaces the game economy in `docs/handoff/garden.md`, but keeps much of the technical groundwork
  (see section 2)._
- _Has the owner's answers of 19 and 20 Nov (three rounds), in section 15. The questions still open,
  and the ones to put to the client, are listed there too._

_**Both surfaces.** This design is for the app **and** the live web app (allirun.allicoin.io, which
serves this app's web build). Because the store release waits for DUNS, the web gets it first. How it
lands on the web app, the server and the back office is in **NekoBite/ALLIAPP-Current
`docs/garden-design.md`**._

## 0. Five pools (owner and client, 2 Dec 2026): this supersedes the money model below

The client's staking sheet replaces Mango/Cherry rain, hidden fruit picked to be paid, and the 6-month lock. The numbers
are in the Google Sheet "ALLI Garden Staking Model". The play layer, art direction and web notes below still hold.

| Pool (tree) | Who stakes | % of each sale | At 25 USD |
|---|---|---|---|
| 1 OTC stakers (Apple 🍎) | The client's OTC stakers: members on this tree's whitelist, ALLI from the in-app balance; staff can also give seeds | 4 | 1.00 |
| 2 ALLI RUN members (Orange 🍊) | Public, but only members with an active ALLI RUN membership; ALLI from the in-app balance (bought on an exchange and deposited) | 4 | 1.00 |
| 3 Investors (Mango 🥭) | Staff plant it (OTC), a second staff member approves | 4 | 1.00 |
| 4 Owner (Pineapple 🍍) | Staff plant it | 12 | 3.00 |
| 5 USDT tree (Cherry 🍒) | Anyone, seeds bought with USDT; off until switched on | 0 | 0.00 |

The rest of a 25 USD sale: referral commission up to 12.50, buyback 5.00, team (app development and marketing) 1.50.

- **Whitelists and given seeds (2 Dec 2026).** Every tree has a whitelist staff manage in the back office; pool 1 is whitelist
  only at launch, and any tree can be switched to it. Staff can also give a member seeds in any tree (a manual stake, no
  ALLI taken from the member), approved by a second staff member. A member who cannot stake sees why on the tree's page,
  and pool 2 offers to activate a membership.
- **Many trees, one tap (2 Dec 2026).** A member can hold many trees of one kind or several; each planting has its own
  lock and its own fruit. "Collect all fruit" on the portfolio picks up every planting at once for an admin-set ALLI fee
  (shown before confirming); picking up one planting from its tree is always free. Trees given for an OTC deal return the
  ALLI the admin set when giving them. A tree is 1,000,000 ALLI.
- **Seeds and shares.** A seed is 1,000,000 ALLI (USDT tree: 100 USDT). A pool holds 1,000 seeds (1,000,000,000 ALLI). A
  staker's share is their seeds ÷ 1,000: 10,000,000 ALLI is 1 %, so 0.01 USD of each 1.00 USD.
- **The unstaked part of a pool stays with the platform.**
- **Paid straight into the wallet at every sale.** The member is notified that fruit is ready; picking it up shows, in
  a popup, the share received from each tree since the last pick-up. Picking up moves no money.
- **The owner's pool is not a tree.** It is a plain dividend, paid into the wallet like the others, with no fruit and no
  pick-up. Whoever holds it sees an "Owner dividends" card on the Garden tab and a dividend report
  (`app/garden/dividends.tsx`): share, what one membership sale pays, today, 7 days, 30 days and all time, the last 14
  days as bars, the latest payments and the holdings.
- **Locked for 3 months**, then any number of seeds can be taken out as ALLI, and the share falls with them. A full pool
  takes no more seeds until someone takes ALLI out.
- **The portfolio** on the Garden tab shows the ALLI staked, what one membership sale pays the member across every pool,
  and what was picked up so far; one page per tree shows how full the pool is and the member's share.
- Screens: `app/(tabs)/garden.tsx`, `app/garden/stake.tsx`, `app/garden/unstake/[id].tsx`, `app/garden/statement.tsx`;
  code in `src/features/garden/orchard/` and `src/services/api/orchard.ts`. Server: ALLIAPP-Current `docs/garden-design.md`
  section 0.

## 1. The idea in one paragraph

The Garden is **ALLI's staking feature, presented as an orchard**. Each tree is one stake, bought at a
price staff set:
- A **Mango** (the ALLI tree) costs **1,000,000 ALLI per seed** and holds that ALLI. Staff plant it for OTC investors.
- A **Cherry** (the USDT tree) costs **100 USDT per seed**. Members plant it themselves from their USDT balance.
- These are the **starting prices**. Staff can change either one.

Both trees pay in **USDT**. Every time someone buys something in ALLI APP, part of the profit, after
referral commission, goes to the tree owners **at that moment**. That share is set by staff and can be
changed at any time. On each tree it hangs as **fruit whose amount is hidden**. The member **picks** a
fruit to reveal the amount, and it is added to their USDT balance.

The lock is **6 months**, a staff setting. When it ends, a member who wants out **sells the tree back to
ALLI** and gets their principal back **in ALLI, at the price of the day they bought**:
- a Mango returns exactly the 1,000,000 ALLI per tree it holds
- a Cherry returns the ALLI its 100 USDT bought on the day it was planted

A new tree starts as a **seed** and grows into a tree the moment its owner completes their first daily
activity. Fruit does not wait for that: a seed earns from the moment it is planted. Daily garden
activities are otherwise for fun. They earn **collectibles and cosmetics**, and never change a balance,
a stake or a reward.

Plantings pay **Garden referral commission**: a program of its own, with generations and rates that
staff set freely.

> Every run in ALLI APP brings rain to the Garden. The rain becomes fruit, and the fruit is yours to pick.

## 2. What changes from the current Garden design

| Current design (handoff) | Garden v2 | Why |
|---|---|---|
| A seed is **bought**: the price is spent | A tree is a **stake** at a fixed, staff-set price (Mango 1,000,000 ALLI, Cherry 100 USDT today). Its principal comes back, in ALLI at the purchase-day price, when the tree is sold back after its lock | Owner: staking feature |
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
| Price per seed (staff-set, starting value) | **1,000,000 ALLI**, a fixed number of ALLI whatever the ALLI price does | **100 USDT** |
| Launch access | **Planted by staff only**, for OTC investors | **Members plant it themselves**, paid from their USDT balance |
| What the tree holds | The 1,000,000 ALLI paid for it, per tree (custodied by the client, off-chain at first) | The ALLI that its 100 USDT is worth on planting day, fixed then. The USDT is debited through `ledger.post` |
| Fruit paid in | **USDT** | **USDT** |
| Reward pool | Mango pool | Cherry pool |
| Lock | **6 months** (staff setting); staff may set another date for an OTC deal | **6 months** (staff setting) |
| Selling it back after the lock | **Exactly the 1,000,000 ALLI per tree it holds**, to the in-app ALLI balance | **The ALLI its USDT bought on planting day** (100 USDT ÷ that day's ALLI price), to the in-app ALLI balance |
| Look | Golden-orange fruit, broad dark-green canopy | Pink blossom season, then deep red cherries |

- **Each tree records the price it was bought at**, the ALLI price that day, its value in USDT, and the
  ALLI it will return. All of them are fixed at planting.
  - **Mango:** the price is in ALLI (1,000,000). Its **value in USDT** is 1,000,000 × the ALLI price on
    planting day. At 0.05 USDT per ALLI that is **50,000 USDT**, the weight of 500 Cherries.
  - **Cherry:** the price is in USDT (100). Its value is the price itself.
  - When staff change a price, only trees planted afterwards cost the new price.
  - Trees already in the ground keep their own terms.
- **Shares follow the value paid.** Inside a pool, each tree's share of a sale is its value in USDT,
  divided by the value of every tree in the pool.
  - At today's prices, every Cherry gets an equal share. Mangos share equally only if they were planted
    when the ALLI price was the same, because a Mango's value is fixed at planting day's ALLI price.
  - A later price change weighs new trees by what they cost. A tree bought for 200 USDT earns twice what a
    100 USDT tree earns.
  - Because the value is fixed at planting, a later move in the ALLI price never changes anyone's share.
- **Two pools, Mango and Cherry**, each with its own share of the rain. The split between them is a staff
  setting.
  - The starting split is a question for the client (section 15).
  - **Owner, 30 Nov: keep two pools.** Without them, a Mango weighing 500 Cherries would take most of a
    shared pool, so the split between pools is what keeps both groups paid.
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
     - The form shows the ALLI this holds: trees × 1,000,000 (the Mango price in ALLI).
     - It also shows the USDT value that sets the tree's weight: ALLI held × the ALLI price today.
     - For example, 3 trees hold 3,000,000 ALLI, which at 0.05 USDT per ALLI is 150,000 USDT of weight.
   - the lock end date (6 months from today by default, from the lock setting)
   - the OTC reference (deal number or payment reference)
   - a staff-only reason, and an optional note the member sees
3. _Recommended:_ **maker-checker**. A second staff member approves before the tree exists, because this
   creates a position worth real money. All of it is audited and idempotent.
4. The member gets a notification: "A Mango tree was planted for you". Their first visit plays a short
   planting moment.
5. The tree shares in every Run sale from the moment it is approved.

### Cherry (self-serve from launch)

1. The member opens **Plant Cherries** and chooses how many trees, at 100 USDT each.
   - The screen shows the lock (6 months, until a date) and the ALLI they will get back at the end
     (100 USDT ÷ today's ALLI price, per tree).
   - Planting is closed while no ALLI price is set (`alliPriceUsdt` = 0).
2. They confirm. One transaction, with an `Idempotency-Key`:
   - the debit through `ledger.post`
   - the grove, its history row, the ALLI price used and the ALLI it will return
   - the pool's total
   - **the Garden referral commission** to the member's sponsors (section 6a)
3. The grove appears as **seeds**. It shares in every Run sale from that moment.

### Selling the tree back (both trees)

- **Before the lock ends, there is no way out.** The tree page shows the unlock date and a progress
  vine; it has no sell button.
- **After the lock ends**, **Sell trees** appears. ALLI buys the tree back **in ALLI**, credited to
  the member's in-app ALLI balance (`alli_balance`, with an `alli_entries` row). It returns the
  principal, priced on the day the tree was bought (owner's decision):
  - **Mango:** exactly the 1,000,000 ALLI per tree it holds, whatever the ALLI price has done since.
  - **Cherry:** the ALLI its USDT bought on planting day. For example, 100 USDT planted at
    0.05 USDT per ALLI returns 2,000 ALLI, whatever the ALLI price is on the day of the sale.
  - Both trees are therefore the same at the end: a fixed number of ALLI, known from the first day and
    shown on the grove page all along.
- **The ALLI stays in the app** until sending ALLI on-chain is built, the same as swapped ALLI today.
- **Every unpicked fruit is picked automatically** in the same transaction, and shown on the sale
  receipt. A member never loses fruit by selling.
- **The tree stops sharing in Run sales** the moment it is sold.
- **In the garden**, the tree is dug up and carried away. It leaves a small signpost in the Garden
  Journal ("Cherry #2, 182 days, 640 fruit"). Cosmetics stay with the member.
- **For investors**, the buttons say plain words ("Sell 10 trees · returns 20,000 ALLI"). The metaphor is
  the decoration, not the label.

## 6a. Garden referral commission

- **A program of its own**, separate from the ALLI RUN and Card programs (owner's decision).
- **Every planting pays it:** a member's Cherry purchase, and staff-planted Mangos (_to confirm:_ section
  15).
- **Generations and rates are set freely by staff**, in the same shape as Run's `commissionLevels`:
  - any depth up to 20 generations
  - each level a percentage of the tree price, or a fixed amount per tree
  - versioned, audited, and edited in the back office under its own permission
- **Paid in the currency the tree was bought in, at the moment of the planting**, in the same
  transaction:
  - Cherry: USDT, credited through `ledger.post`, as Run commission is.
  - Mango: ALLI, to `alli_balance`. _To confirm._
- **Never more than the price.** Validation refuses levels that add up to more than a tree's price, as
  it does for Run.
- **Who qualifies** is a setting of this program, separate from Run's `requireActiveMembership`. It
  could be "has an active membership", "owns a growing tree", or nobody needs to qualify.
- **Commission and principal:** commission is paid from the USDT the platform receives. It does not
  reduce what the planter gets back, which is the full principal in ALLI.

## 6. Where the fruit comes from: rain at every Run sale

```
A member buys a membership or extra runs in ALLI APP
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
  - The owner is undecided.
  - **Launch without it.** It can be added later without touching anyone's past fruit, because it only
    changes how future rain is shared out.

## 7. Fruit: hidden until picked

### How fruit grows

- **Every Run sale makes the fruit on every tree in the pool grow.** The member sees rain arriving
  through the day as fruit swelling and ripening. That is the visible form of "every USDT paid into Run
  goes to the tree owners".
- **No condition stands between a sale and a member's fruit** (owner's decision): no minimum, no care,
  no activity, no growth stage. Every Run sale adds to the fruit of every tree in the pool, seeds
  included.
  - A fruit holds **the sales since the last one ripened**, so amounts vary from fruit to fruit and each
    pick is a small surprise. It is a surprise about the member's own money, not a lottery.
  - **How sales become fruit is a display choice only:** one fruit per sale, or per hour of sales. It
    keeps the tree readable, and it never holds money back.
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
- **A seed that has not grown yet** puts its fruit in a basket beside it, ready to pick. Rewards start
  the moment it is planted. Growth never delays money.

## 8. What the tree's look means

- **Seed, then tree** (owner's decision): a new planting shows as a seed in the ground.
  - **The moment its owner completes their first daily activity, every seed they own grows into a full
    tree, instantly**, with a growth animation.
  - This is the onboarding hook. It brings a new member into the play layer on day one.
  - It changes nothing about money: a seed earns from the moment it is planted.
  - _Option, later:_ small seasonal or age touches on a grown tree (more blossoms after a few months).
    Purely cosmetic.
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
| **Morning dew** | Tap to water each tree once a day. **Ships at launch**: it is the first daily activity, and it grows a member's seeds into trees | Streak; streak milestones unlock pots and fences |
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
| **Grove page** | The scene (seed or tree) with its fruit, the plaque (tree count and type), the lock vine and the basket. The ALLI it returns, unlock date, picked in the last 30 days, total picked. Today's activities, with a "Water your seeds to grow them" prompt while it is still a seed |
| **Pick reveal** | The fruit drops, the amount appears, and a line says the balance went up |
| **Statement view** | For investors: a table of trees, picks per day, totals, the last-30-days figure from picked fruit, and CSV/PDF export. Unpicked fruit appear as a count |
| **Plant Cherries** | Number of trees × 100 USDT (the price staff set), the USDT balance, and three clear lines: rewards vary and are not guaranteed; the money is locked for 6 months, until the date shown; selling back returns **N ALLI** (today's ALLI price is shown). Confirm |
| **Sell trees** | Only after the lock ends. It shows the ALLI returned (fixed since planting) and the fruit that will be picked with it. Confirm, then a receipt |
| **Activities** | The shared minigame shell (already built), with collectible rewards |
| **Journal and Decorate** | Collection pages, and an editor to place cosmetics |

Mango has no "plant" screen for members, only an empty state: _"Mango trees are planted by the ALLI
team for ALLI holders. Contact us."_

## 11. Back office

- **Garden settings** (a page like `pageQuests`):
  - **the payout ratio:** the garden share (0–100% of Run profit) and the Mango/Cherry split
  - **tree prices:** Mango in ALLI (1,000,000 at launch), Cherry in USDT (100 at launch). A Mango's USDT
    value, which sets its weight, follows from the existing ALLI price (`alliPriceUsdt`) on its planting
    day. A Cherry's ALLI return follows from the same price on its planting day
  - **the lock:** 6 months at launch, adjustable. It applies to new plantings only
  - Cherry: on/off, any maximum per member
  - an optional cap per pool
  - each pool's on/off switch
- **Plant Mangos:** form (member, number of trees, lock, OTC reference) plus an approval queue
  (maker-checker), and a list of groves with their OTC references.
- **Garden commission:** its own page, like Commission Config:
  - the levels (generations, % or fixed per tree)
  - who qualifies
  - whether staff-planted Mangos pay it
  - a commission ledger filtered to the Garden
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
  - `garden.settings` (a commission-level permission, since it moves money; it covers the Garden
    commission levels too)

## 12. Data sketch (ALLIAPP-Current, migrations 014+)

**Money layer**
```
garden_pools           pool ENUM('mango','cherry'), total_value (USDT), acc_per_unit (high precision),
                       reservoir, updated_at
garden_stakes          one row per grove (a planting of N trees):
                       id, user_id, tree ENUM('mango','cherry'), trees, price_per_tree, price_currency ENUM('alli','usdt'),
                       value (USDT: Cherry = trees × price; Mango = trees × price × alli_price_at_plant;
                       the weight), usdt_paid (Cherry), alli_paid (Mango), alli_price_at_plant,
                       alli_returned_on_sale (both trees: fixed at planting),
                       grown_at (first daily activity; display only),
                       status ENUM('pending_approval','active','sold'),
                       planted_at, lock_until, source ENUM('staff_otc','self'), otc_ref,
                       acc_at_last_pick, last_inflow_picked, planted_by, approved_by, settings_version
garden_stake_entries   signed history per grove (planted, sold), total after
garden_inflows         id, pool, purchase_id, profit, rain, acc_after, settings_version
                       (UNIQUE purchase_id, pool)
garden_picks           id, stake_id, user_id, from_inflow, to_inflow, amount, ledger_entry_id
garden_sales           stake_id, alli_returned, fruit_picked, alli_entry_id
garden_commissions     stake_id, level, sponsor_id, rule ('percent:10' / 'fixed:5'), amount, currency,
                       ledger_entry_id or alli_entry_id, settings_version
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
2. **Referral commission on plantings** (decided: yes, its own program).
   - It is paid from the USDT the platform receives. The planter's ALLI comes back in full.
   - Multi-level commission on an investment-like product is one more thing the legal review must look
     at (item 1).
   - The rates in `docs/referral-programs.md` (20/5/5%) were placeholders, and the new program replaces
     them.
3. **Sustainability.** Fruit depends on Run sales. If Run slows, fruit shrinks. The pool can never
   overpay, so that is safe, but members must understand it. The Plant screen and the Statement view
   have to be honest about it.
4. **Unpicked fruit is a liability.** It is owed to members even if they never come back. The back
   office has to show it, and the client's books have to carry it.
5. **Where OTC ALLI lives.** A Mango is a promise to buy the tree back. Is the ALLI in a client-held
   wallet? Is it reconciled?
6. **Cherry holders get ALLI back, not USDT.** They pay 100 USDT and, when they sell back, receive the
   ALLI that 100 USDT bought on planting day. What that ALLI is worth by then depends on ALLI.
   - **The number is fixed and shown from day one**, so nobody is surprised at the end.
   - **The planting-day price is set by staff** (`alliPriceUsdt`). Show it on the Plant screen and on
     the grove page.
   - Say plainly on the Plant screen that selling back pays ALLI, not USDT.
   - **The ALLI cannot leave the app** until on-chain sending is built.
   - **On the client's books**, the 100 USDT stays with the platform, less commission, and what it owes
     is a fixed amount of ALLI.
7. **The web tree loads slowly.** The spike (section 14) proved Skia works on the web, but CanvasKit
   takes 18 s on a slow phone connection as served today. The fixes are compression or Rive.

## 14. Visual direction (not 8-bit)

### Constraints from the handoff

- **The art license must allow use in a crypto/blockchain product.** The best-matching pack found
  earlier (Seliel's Growable Trees) does not.
- **The web build serves image files publicly.** Some licenses require assets to be protected from
  extraction, so check that clause too.
- **We need specific things no generic pack has:** mango and cherry trees (a seed, the grow-up moment, the grown tree), with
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
  `grown` (seed or tree), a `grow` trigger, `ripeFruit`, `growing` 0–1, `season`, `blossom` 0–1, `rain` 0–1, `pot`/`plaque` cosmetic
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
  - 2 trees: seed, grow-up animation, grown tree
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
consistency across the tree states and animations and the uncertain ownership of the output.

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
   - _Changed by the owner on 30 Nov, see decision 14: the Mango is now 1,000,000 ALLI per seed._
8. **A pool with no trees:** its rain stays with the platform.
9. **The payout ratio** (the garden share and the split) **is adjustable by staff.**

### Decided by the owner, 20 Nov 2026 (third round)

10. **Selling back returns the principal at the purchase-day price.** A Cherry returns the ALLI its USDT
    bought on planting day, and a Mango returns its ALLI.
11. **The lock is 6 months, adjustable by staff.**
12. **No condition stands between a sale and the fruit.**
    - A seed grows into a tree the moment its owner completes their first daily activity.
    - That growth is visual, and the fruit comes regardless.
13. **Plantings pay referral commission**, in a program separate from Run and the Card. Its generations
    and rates are set freely by staff.

### Decided by the owner, 30 Nov 2026 (fourth round)

14. **Starting prices per seed: the ALLI tree (Mango) is 1,000,000 ALLI, the USDT tree (Cherry) is 100 USDT.**
    - The Mango price is **a fixed number of ALLI**, not a USDT amount. It replaces "100 USDT worth of ALLI".
    - A Mango's value in USDT (its weight in the pool) is 1,000,000 × the ALLI price on planting day, fixed
      then. At 0.05 USDT per ALLI that is 50,000 USDT. At 0.25 it is 250,000 USDT.
    - Both prices are starting values. Staff can change them, and a change affects new trees only.
15. **Two pools stay**, Mango and Cherry, with a staff-set split between them.

### To ask the client

- **The starting payout ratio:** the garden share (% of Run profit after referral commission) and the
  Mango/Cherry split. Or should the two trees share one pool?

### Still open

0. **Is 1,000,000 ALLI the right size?** At the 0.05 USDT per ALLI used in this doc it is 50,000 USDT a
   seed. At the 0.25 in the swap tests it is 250,000 USDT. Confirm which ALLI price the client has in mind,
   because the Mango pool's weight, the OTC deal sizes and the commission amounts all scale with it.

1. **Garden commission details:**
   - Do staff-planted (OTC) Mangos pay it?
   - Is a Mango's commission paid in ALLI?
   - Who qualifies to earn it?
   - Does the Garden get its own invite links and team tree, or use the existing ALLI RUN sponsor?
2. **A cap or reservoir on yield:** the owner is undecided. The plan is to launch without one.
3. **Any maximum number of trees per member.**
4. **OTC custody:** where the staked ALLI is held, and who reconciles it.
5. **Legal review:** who handles it, and before which phase.
6. **Visual direction and budget:** Direction 1 with a commissioned artist, or start with 2 or 4?

## 16. Phasing

> **Status, 2 Dec 2026:** Phase 1's money core and screens are built in the five-pool form (section 0); the morning dew is the one daily activity. Phase 2 (the other activities, the Journal, cosmetics, final art) and Phase 3 are not built.

| Phase | Ships | Depends on |
|---|---|---|
| **0: decide** | The remaining answers, legal opinion, art brief, the web tree spike | — |
| **1: Launch** | Staff-planted Mangos with approval, self-serve Cherries, rain at every Run sale, fruit and picking, selling back in ALLI after the lock, Garden referral commission, seeds that grow into trees, **Morning dew** (the one daily activity at launch), the Statement view, back office. Placeholder art acceptable | The client's payout ratio; still-open questions 1, 4 and 5 |
| **2: Play** | The other daily activities, the Journal, first cosmetics, final art | Art |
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
