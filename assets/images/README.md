# Images

Everything here is drawn through `src/assets/images.ts`; screens do not `require` these files directly.

| Folder | What | Where it shows |
|---|---|---|
| `tiers/` | Shoe tier medals: `leather`, `silver`, `gold` | ALLI RUN tab ("Your shoes"), run summary |
| `ranks/` | Referral rank badges `level-1` … `level-10` | Referral hub, program page |
| `fx/confetti.png` | Confetti overlay | Run summary, when the daily quest pays |
| `membership/` | The two membership popup pictures, `join` and `expired` (16:9; made for ALLI, not from the kit; `expired` to be added). No words in them: the headline is live text drawn over the sky | Popup over Today |
| `brands/` | Google, Facebook, Visa marks | Sign-in buttons, ALLI Card |

Icons are not files here: they are the kit's outlines, generated into `src/assets/icons.generated.ts`
by `tools/wireframes/icons.js` (see `design/trackfit/README.md`).

## Source and licence

All files in this folder are taken from the **TrackFit – Step Counter & Tracker App UI Kit**
(Figma), resized and stripped of metadata. The kit is a paid, licensed product: these files may ship
inside the app, but must not be redistributed on their own. **Keep this repository private while
they are in it.**

Pack names, for finding the originals: Leather = `Tier=Basic`, Silver = `Tier=Platinum`,
Gold = `Tier=Champion` (matched by look, not by the pack's tier names); ranks = `Badge Levels`
`Level 1` … `Level 10`.

The Google, Facebook and Visa marks are trademarks of their owners and are used only to identify
those services. The X mark on the sign-in button is not a file: it is the CC0 path from Simple Icons,
drawn in `src/components/Art.tsx`.
