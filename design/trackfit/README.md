# TrackFit kit → ALLI

The app's look comes from the **TrackFit – Step Counter & Tracker App UI Kit** (Figma), with the
kit's purple brand replaced by ALLI green `#3FBE7A`, in a light and a dark theme. What the app
*does* — screens, flows, copy, numbers — still follows the ALLI wireframe in
[`design/wireframes/`](../wireframes/README.md).

`tokens.json` is the kit's colour table: every token in its `Themes` collection with its *Modern
Light* and *Modern Dark* value, plus the primitives they point at. `src/theme/themes.ts` is written
from it, and `src/theme/themes.test.ts` fails if a theme token drifts from the kit's.

The kit file itself is **not** in the repository (21 MB, and a paid, licensed product). The tools
below take its path. `tokens.json` records the SHA-256 of the copy it was read from.

## Where each screen comes from

| ALLI route | Kit frame(s) | Notes |
|---|---|---|
| `/welcome` | 1 splash · 2–4 walkthrough | The phone shows live ALLI components, not the kit's TrackFit screenshots |
| `/sign-in` | 5 welcome · 16 sign in · 20 OTP | Email code instead of a password; the kit's keypad and PIN boxes |
| `/onboarding/wallet`, `/market/order/[id]` | 22 · 43 success | The kit's success burst |
| `/(tabs)` Today | 25–29 home | Step ring with the play button, metric columns, the week in rings |
| `/(tabs)/run` | 26 · 32 report | Metrics, bar chart, the History list |
| `/run/report` | 32 report | Kit's kcal → stars; month of quest rings |
| `/run/history` | 34 history | No delete: runs are the server's ledger |
| `/account`, `/account/appearance` | 37 account · 60–61 appearance · 68 logout | Replaces the avatar pop-up; the theme switch lives here |
| `/achievements` | 44–46 achievements | ALLI's levels are referral ranks (`src/features/referrals/rank.ts`) |
| Credits, checkout, stars, wallet, garden, market, referrals | — | Built from the kit's components: cards, chips, tabs, sheets, dialogs, promo banner |

Tab bar: the kit's menu bar, drawn in `app/(tabs)/_layout.tsx`. Icons: Iconly and the kit's own
set, `src/components/Icon.tsx`.

## Where the app departs from the kit, and why

| What | Kit | App | Why |
|---|---|---|---|
| Brand colour | `#7F27FF` purple | `#3FBE7A` ALLI green | ALLI's colour |
| Text on the brand fill | white | `#181A20` | White on the green is 2.4:1; dark is 7.3:1 |
| Green text on light surfaces | brand colour | `#27764C` | The brand green is 2.4:1 on white |
| Faint text, idle tab labels (light) | `#9E9E9E` | `#707070` | 2.7:1 → 4.9:1 on white |
| Status colours (light) | tuned for dark | deepened | The app prints them as text |
| Fields and tiles (dark) | `Light 4` = card colour | `Dark/4` | The app puts fields inside cards |
| Track / map screens | street-map artwork | the drawn route | The kit's map is Manhattan and would read as the runner's own location |
| Garden | — | unchanged scene art | The kit has nothing for it |

`src/theme/themes.test.ts` checks every other token against `tokens.json`, and checks that all
text colours reach 4.5:1 on the surfaces they sit on, in both themes.

## Re-running the tools

With the kit saved locally (**File → Save local copy** in Figma):

```bash
cd tools/wireframes && npm install
```

```bash
node tokens.js /path/to/TrackFit.fig ../../design/trackfit/tokens.json
```

```bash
node icons.js /path/to/TrackFit.fig
```

```bash
node render.js --fig /path/to/TrackFit.fig --out ./out --match '^\d+_(Dark|Light)_' --background '#e5e5e5'
```

To add an icon, name it in `tools/wireframes/trackfit.icons.json` (`"Outline/Home"` is Iconly
Regular, `"add:fire"` one of the kit's additional icons) and run `icons.js` again.

## Reverse-engineering notes

The `.fig` was read offline, the same way as the ALLI wireframe: it is a zip holding a
kiwi-encoded document and its images. [REA](https://github.com/morluto/rea) (`rea-agents` 6.8.0)
was used to inventory the archive (149 entries: the document, a thumbnail, metadata and 144
images); REA has no Figma decoder, so decoding is `tools/wireframes/fig.js` and `resolve.js`.
Component instances are stored as their master plus overrides, and colours as variables resolved
per page mode; `resolve.js` expands both, which is what lets the kit's Light and Dark pages render
as designed.

## Licence

The kit is a paid product. Its extracted assets (badges, medals, confetti, icon outlines) may ship
inside the app but must not be redistributed on their own. **Keep this repository private** while
they are in it. See [`assets/images/README.md`](../../assets/images/README.md).
