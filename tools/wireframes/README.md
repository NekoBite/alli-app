# Figma file tools

Read a Figma `.fig` export offline: no Figma seat, no API calls. The Figma MCP connector stops
answering once the Starter plan's tool-call allowance is spent, so the app's designs are always
read from exported files.

```bash
cd tools/wireframes && npm install
```

| Tool | What it does |
|---|---|
| `fig.js` | Decodes a `.fig` (a zip of a kiwi document and its images) into nodes, a parent → children index and an image reader |
| `resolve.js` | Expands component instances (master + `symbolOverrides` + `derivedSymbolData`) and resolves variable-bound colours for a page's Light or Dark mode |
| `render.js` | Draws frames to PNG in Chromium: shapes, text, strokes, gradients, images and vector paths |
| `tokens.js` | Writes a kit's colour tokens, Light and Dark, as JSON (`design/trackfit/tokens.json`) |
| `icons.js` | Exports the icons named in `trackfit.icons.json` as path data (`src/assets/icons.generated.ts`) |
| `notes.js` | Prints every wireframe screen's FUNCTION notes as Markdown |

## ALLI wireframe

```bash
node render.js                      # every section and screen → ./out/*.png
node render.js 2. 6.6               # only frames whose name starts with 2. or 6.6
npm run notes                       # → design/wireframes/FUNCTION_NOTES.md
```

Export a fresh `.fig` from Figma with **File → Save local copy** and drop it over
`design/wireframes/ALLI_App_Wireframe.fig`.

## TrackFit kit

See [`design/trackfit/README.md`](../../design/trackfit/README.md) for the commands. The kit file
is not committed; every tool takes its path as the first argument.

## Notes

`render.js` needs the fonts from the app's `node_modules/@expo-google-fonts` (run `npm install` at
the root first) and a Chromium (`CHROME_PATH`, default `/opt/pw-browsers/chromium`, the one
preinstalled in Claude Code cloud sessions). Masks and blend modes are not drawn, and text-fill
gradients render as flat colour: close enough to build from, not a replacement for Figma.
