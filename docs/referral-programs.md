# Referral programs — one per feature

Product decisions for ALLI's referral system, agreed September 2026, revised November 2026.

**ALLI RUN follows the live ALLI APP back end** (NekoBite/ALLIAPP-Current, the system members use today)
exactly; see §2a. The Garden, Marketplace and Card programs keep the per-feature model below, including
the roll-up rule in §3, which applies to them and **not** to ALLI RUN.

Wireframes: Figma file "ALLI-App-Wireframe", section *06 · Referral programs*
(screens 6.1–6.7). That section is not built yet because the Figma plan's tool-call limit was reached.

## 1. Separate programs, separate teams

Each feature runs its **own** referral program:

- its own invite code and link (`RUN-…`, `GRD-…`, `MKT-…`, `CRD-…` → `alli.app/r/<code>`);
- its own sponsor tree: a friend who signs up through your Garden link joins your
  Garden team only. They have no sponsor in Run, Market or Card unless they also use
  a link for that program;
- its own commission trigger, rates, qualification rule and payout ledger.

So a member's sponsor is stored **per program** (`sponsor(member, program)`), not
once per member. A member can have a different sponsor in every program, and every
program's tree must be acyclic on its own (reject self-referral and cycles at write
time).

Attribution happens when the invitee first joins that program. A later link from
another member does not move them.

## 2. Programs

Rates for ALLI RUN come from AURA RUN. The rest are **proposals**. They are placeholders to
tune, and the back office should hold them as configuration, not constants.

ALLI RUN's Gen 1 rate was 40% until about 31 Oct 2026 and has been 20% since 1 Nov, per the AURA RUN
admin panel's own commission ledger (`reference/aura-run-referral-model.md` §"Rates"). Who changed it, and
why, is not known. Which rate ALLI launches with is the client's decision.

**Rates are configuration, not code.** The `referral_rates` table (migration 007) holds a rate set per
program with the date it takes effect; the set in force when a purchase is fulfilled is the one used,
and each commission row records its `rate_bps`, so a later change never rewrites what was paid. The
values below are the defaults in `src/features/referrals/rules.ts`, used until a set exists. The app
reads the live rates from `GET /v1/referrals/rates` and builds its on-screen text from them.

| Program | Trigger (commissionable event) | Generations & rates | Paid in | Qualified to earn |
|---|---|---|---|---|
| ALLI RUN | Team member buys or renews a **membership**; buys **extra runs** (percent levels only) | The settings' `commissionLevels`: percent or fixed USDT per generation, any depth up to 20. **Start at 0** until the client sets them | USDT, credited to the custodial balance at once | Active membership (when `requireActiveMembership` is on, the default). Shoe tier plays no part |
| Garden | Team member buys seeds | Gen 1 20% · Gen 2–3 5% each | Same currency as the seed (ALLI or USDT) | Owns at least one growing tree **and** active membership |
| Marketplace | Team member's completed order (after the return window), paid from the platform fee | Gen 1 1% · Gen 2 0.5% of order value | Currency of the order | Any tier; identity check for payouts over 100 USDT |
| ALLI Card | Team member activates a card; share of their spend | Proposed: 5 USDT per activation + 0.2% of spend, Gen 1 only | USDT | TBD at launch (waitlist until then) |

Gen 5 and deeper are tracked in each tree but never paid.

## 2a. ALLI RUN: the live model, rule for rule

Implemented in `server/src/custody/purchases.ts` (`payRunCommissions`), ported from the live system's
`src/services/purchase.js` and tested against the same scenarios (`server/test/commissions.test.ts`).

1. **What pays.** A membership purchase or renewal pays every level. An extra-run purchase pays the
   **percent** levels only, and only while `extraRunCommission` is on: a fixed 5 USDT level on a
   0.83 USDT purchase would pay out more than the platform earned. A shoe upgrade pays nothing.
2. **Whom.** Level g goes to the g-th sponsor above the buyer in the ALLI RUN tree, for as many levels
   as the settings hold. percent = % of the price; fixed = that many USDT.
3. **Lapsed sponsors.** With `requireActiveMembership` on, a sponsor whose membership has lapsed is
   skipped. Their share is **not** passed up (no roll-up, no compression) and nothing is booked: it
   stays with the platform. Turning the setting off pays every sponsor in the chain.
4. **How.** Credited to the sponsor's USDT balance in the buyer's own transaction: the debit, the
   membership, the run credits and every commission happen together or not at all. Members withdraw
   from that balance (admin review, then the payout worker).
5. **Never more than the price.** Settings validation refuses levels whose total exceeds the
   membership price, or percent levels above 100% while extra runs pay commission; the purchase checks
   again before it commits.
6. **Rates are versioned settings.** Each purchase records the settings version it used and each
   commission row records its rule (`percent:10`, `fixed:1`), so a later change never rewrites history.
   They are edited in the back office (`PUT /v1/admin/settings/run`, permission `edit_commission`), not
   through `referral_rates`, which now holds Garden, Market and Card only.
7. **However the buyer paid.** A membership or extra runs paid on chain through PaymentRouter, in USDT
   or ALLI, pays the same commission, on the USDT list price of the settings version the quote was
   priced under.
8. **Sponsor fixed at sign-up.** The invite (a `RUN-` code or a username, `/r/<username>`) places a new
   account when it signs up. It can still be attached straight after (the app's deep link), but never
   once the member has bought a membership or extra runs. With `referralRequired` on, a new account
   needs a valid invite.

## 3. Roll-up rule (compression) — Garden and Marketplace

Decided: **roll-up with a Gen 1 exception.**

For a qualifying purchase of amount `A` by buyer `b` in program `p`, for each paid
generation `g = 1 … G(p)`:

1. `a` = the g-th sponsor above `b` in program `p`'s tree. `share = rate(p, g) × A`.
2. If there is no sponsor at that depth → the share is not paid out (stays with the
   project).
3. If `a` is qualified → pay `a`.
4. If `a` is **not** qualified:
   - `g = 1` (the buyer's direct sponsor) → the share goes to the **ALLI treasury**,
     booked as project revenue or earmarked for supply burn;
   - `g ≥ 2` → the share **rolls up** to the nearest qualified member above `a`,
     who receives it on top of their own generation's share.

Qualification is judged at payout time (when the purchase is confirmed), not at
sign-up.

### Worked example (100 USDT purchase, a program with four paid generations)

Chain above the buyer: G1 Silver, active · G2 Leather · G3 Silver, active ·
G4 Silver, membership lapsed · G5 Gold, active.

| Gen | Member | Qualified? | Share | Paid to |
|---|---|---|---|---|
| 1 | G1 | yes | 20 | G1 |
| 2 | G2 | no (Leather) | 10 | rolls up → G3 |
| 3 | G3 | yes | 10 | G3 (G3 gets 20 in total) |
| 4 | G4 | no (lapsed) | 10 | rolls up → G5 |

If G1 had been Leather, their 20 would go to the treasury, not to G2.

### Open points on roll-up

- **How far up a share can roll.** The assumption here is no depth limit: the
  search keeps going up the tree (past Gen 4, as G5 does above) until it finds a
  qualified member. If it reaches the top without one, the share goes to the
  treasury. Confirm, or cap it at the program's paid depth.
- **Treasury split.** How much of treasury inflow is burned versus kept as revenue,
  and how often burns happen.

## 4. Member-facing surfaces

- **Referral hub** (6.1): total earned across programs, paid-out and rolled-up
  amounts, and one card per program showing earned, team size, rate and status
  (Earning / Locked / Coming soon).
- **Program detail** (6.2–6.5): earned, team size, rates, the trigger in plain
  words, the qualification checklist, a roll-up explainer, the invite link, and team by
  generation.
- **Downline tree** (6.6): one tree per program, masked emails, tier badges;
  unqualified members are tagged "rolls up".
- **Share invite** (6.7): program switcher that changes the code, QR and reward text.
- **Entry points**: an "Invite" banner on each feature tab linking to that program.
- Every share surface carries an earnings disclaimer ("no guaranteed income").

## 5. Before launch

The ALLI RUN program pays mostly on downline purchases of a tier upgrade. That
structure is what regulators look at when judging whether a scheme is an illegal pyramid
(for example Thailand's Direct Sales and Direct Marketing Act), and paying in a
token adds its own rules. Get a legal review of the commission structure and
disclosures before release.
