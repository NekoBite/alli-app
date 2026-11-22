# AURA RUN migration tools

Operator-run tools for reading the old AURA RUN admin panel and preparing a migration into ALLI.
Everything here runs **on your machine**, in a browser **you** log in to. Nothing receives or stores
a credential. The output holds personal data: it stays on your machine and out of git
(`capture/` is ignored).

| Tool | What it does |
|---|---|
| **`console-archive.js`** | **Start here.** Paste into the browser console on the old admin panel. Reads members, the whole commission ledger and every profile (sponsor, downline, balances, wallet, withdrawals, transactions) and downloads one `aura-archive-<date>.json` for the ALLI back office to import. Nothing to install. |
| `crawl-admin.mjs` | Reads the dashboard, the Members list, the whole Commissions ledger and every member's profile. **Read-only.** |
| `redact-har.mjs` | Strips a browser network recording (HAR) so it can be shared. |
| `console-export.js`, `export-members.mjs` | The earlier Members-list-only exporters. The crawler replaces them. |
| `verify-commissions.mjs` | Replays the old commission ledger through ALLI's rules and says which one the old system used. |
| `import-members.mjs` | Dry-run importer: turns `members.csv` into reviewable JSON and seed SQL. |

## The archive in four steps (browser console, nothing to install)

1. Open the old admin panel (`admin-aurarun.lnw.dev`) in Chrome and log in as usual. Wait for the Dashboard.
2. Open DevTools (F12 or Cmd+Option+J) → **Console**. If Chrome asks, type `allow pasting` and press Enter.
3. Open [`console-archive.js`](console-archive.js), copy **all** of it, paste it into the console, press Enter.
   A small panel appears at the bottom right showing progress. About 1,200 profiles take 25–40 minutes;
   leave the tab open (another tab is fine).
4. When it says **DONE**, the browser downloads `aura-archive-<date>.json`. Upload that file in the ALLI back office:
   **Old accounts → Import archive**.

**You can always get a file.** The panel's **Download now** button stops reading and downloads everything saved so
far. Members whose profile is not read yet are still in the file (with their Members-list tier, status and balances)
and are listed in `checks.noProfile`; the file says `"partial": true`. To download what earlier runs saved without
opening a single page (say, after the browser reloaded the tab), run this in the console, then paste the script:

```js
window.AURA_ARCHIVE = { exportOnly: true }
```

Import the partial file now if you need it; run the script again later (without `exportOnly`) to read the rest and
import the newer file. The import updates each member it already has.

**Dates.** The panel prints dates in the viewer's browser locale: day first (`21/11/2026, 18:33:46`) or, in an
American-English browser, month first with AM/PM (`11/21/2026, 6:33:46 PM`). The script works out which from the
whole run and writes the order it used as `dateOrder` in the file. Files from the first version of the script read
every date day first; download them again with `exportOnly` (it re-reads every date from the saved page text). The
back office refuses a file with impossible dates.

**Safari: "This webpage was reloaded because it was using significant memory".** That reload ends the script (the
saved profiles stay). Use Chrome if you can. In Safari, close Web Inspector once the panel has started (it keeps every
page the frame loads in memory), keep other heavy tabs closed, and paste again after a reload: it continues where it
stopped. The script replaces its reading frame every 20 profiles to release memory (`recycleEvery` changes that).

If the panel logs you out, or you press **Stop**: log in again and paste the script again. Every profile is saved
in the browser as it is read, so it carries on where it stopped. To start over from nothing, run
`window.AURA_ARCHIVE = { fresh: true }` in the console first. A trial run of 20 profiles:
`window.AURA_ARCHIVE = { limit: 20 }`.

It reads pages in an iframe inside its progress panel (or a pop-up window, if the panel refuses iframes: allow
pop-ups for the site when Chrome asks). It only opens pages, clicks **Next**, and, for a member whose page it
cannot find any other way, types the email into **Search by email**. It never touches Activate, Suspend, Ban or
Save. The file holds every member's email, wallet and balances: keep it on your machine.

What the file holds: `members[]` (one per member: tier, status, balances, wallet, sponsor, direct referrals,
commissions earned, withdrawals, upgrades, recent transactions), `commissions[]` (the whole Commissions ledger),
`checks` (members whose profile could not be read, sponsors that disagree with the sponsor's own referral list)
and `raw` (each profile's page text, so it can be re-parsed later without the panel).

To change the script, edit `console-archive.src.js` and run `npm run build:console`; the parsers are inlined
from `lib/`. `npm run test:console` pastes it into Chromium against the mock panel (logout and resume, a panel
that refuses iframes, full sponsor tree, full wallets).

## Running the crawler (Playwright, the alternative)

```bash
cd tools/aura-migration
npm install
npx playwright install chromium     # once
```

**1. Probe first.** Reads one page of each list and three profiles, then prints what the parser made
of them. This is the check that the crawler understands the real pages.

```bash
npm run probe
```

A Chromium window opens. Log in yourself, wait for the Dashboard, then press Enter in the terminal.
If a field in the printout is `null`, or a section is empty on a profile that has data, stop and send
the files in `capture/probe/details/`. They hold each page's raw text, so the parser can be fixed
without crawling again.

**2. Then the full crawl.**

```bash
npm run crawl
```

About 1,200 profile pages: expect 30–50 minutes. It pauses between pages, saves every profile as it
goes, and can be stopped with Ctrl-C and re-run: it resumes where it stopped. If the panel logs you
out it says so and stops; log in again and re-run the same command.

Useful flags: `--delay 1500` to go slower, `--limit 50` to try a slice, `--force` to re-read profiles
already on disk, `--only consolidate` to rebuild the outputs from disk without a browser.

## Checking ALLI's commissions against the old system

After a full crawl:

```bash
npm run verify
```

It replays every historical upgrade in the old ledger through ALLI's own `splitCommission`, and through
the alternatives a 4-level plan could use, then reports which rule reproduces what the old system paid:

| Rule | What happens to an unqualified ancestor's share |
|---|---|
| `rollup` (ALLI's) | passes up to the nearest qualified member; an unqualified Gen 1's goes to the treasury |
| `rollup-all` | passes up for every generation, Gen 1 included |
| `skip` | is simply not paid |
| `compress` | unqualified members are skipped over and the qualified ones are counted in order |

It reports whether the old system matches, and where it does not, exactly which upgrades differ.

**What it can and cannot tell.** It can only separate the rules on an upgrade whose sponsor chain has an
unqualified member with a qualified one above. If the ledger has none, it says **undetermined** rather than
guess, and that question goes to the client. Amounts alone cannot tell `skip` from `compress` while Gen 2–4
all pay the same rate, so it also compares the `Gen` label on each row and reports both.

Membership expiry is not on the profile, so "who qualified" is taken from who the old system actually paid,
which isolates the distribution rule. Section 3 of the output then shows where "paid" and "Silver+" disagree,
which is the lapsed-membership signal.

It also answers the open trigger question: section 4 shows whether upgrades beyond the first Silver, and which
transaction types, are followed by a commission.

The console summary carries numbers and verdicts only, no emails, so it is safe to paste. Detail goes to
`capture/private/verify-*` (real emails) and `capture/shareable/verify-*` (aliased).

## Why it is read-only

It only navigates and clicks "Next". It never touches Activate, Suspend, Ban or Save on a profile.
On top of that, once you press Enter the browser **refuses every request that is not a GET**, so even
a stray click could not change a member. The refused requests are listed in `capture/run.json`.
If a list comes back empty because the panel reads data with POST, re-run with
`--allow-write "<regex matching that URL>"`.

## What you get

```
capture/
  private/      real emails, wallets and balances. Keep on this machine. Never commit.
    members.csv  members.json  commissions.csv  sponsors.csv  report.json
  shareable/    the same figures with every email replaced by an alias, no wallets, no ids.
    members.csv  commissions.csv  sponsors.csv  rates.json  report.json
  rates.json    every commission rate seen, and where it changed
  details/      each profile's raw text and the panel's own JSON (re-parseable)
  api/          the JSON behind each list page
```

`shareable/` is what to send for review. It is enough to see the commission-rate history, the
sponsor tree's shape, tier counts and balances, without naming anyone.

`report.json` cross-checks the capture against itself: each profile's "Referral earned" against the
commission ledger, each member's sponsor against the sponsor's own referral list, and how many
profiles the panel capped. Read it before trusting the data.

**Known limits.** The panel caps a profile's commission and withdrawal lists at 10 and its recent
transactions at 15, so a profile is not a full history. The Commissions list is the complete
commission ledger. Withdrawal and deposit history beyond those caps is not available from this panel.

## Tests

```bash
npm test            # parsers and consolidation: no browser, no network
npm run test:e2e    # the real crawler against a local mock of the panel (needs Playwright)
```

The mock reproduces the awkward parts on purpose: rows with no links, live Ban and Save buttons, a
POST fired on every page load, capped lists. Every email in the tests is invented.
