/**
 * Exports icons from a kit .fig as SVG path data for src/components/Icon.tsx.
 *
 *   node icons.js <kit.fig> [manifest.json] [out.ts]
 *
 * The manifest maps the app's icon name to the kit component: "Outline/Home" and "Bold/Home" are
 * Iconly (Regular), "add:fire" is one of the kit's additional icons, anything else is a component
 * name in full. Each icon is flattened to filled paths in its own box, so the app tints it with
 * one colour; the kit's clip masks are dropped.
 */
const fs = require('fs');
const path = require('path');
const { load } = require('./fig');
const { makeResolver } = require('./resolve');
const { IDENTITY, multiply, pathData } = require('./geom');

const figPath = process.argv[2];
if (!figPath) throw new Error('usage: node icons.js <kit.fig> [manifest.json] [out.ts]');
const manifestPath = process.argv[3] || path.join(__dirname, 'trackfit.icons.json');
const outPath = process.argv[4] || path.join(__dirname, '../../src/assets/icons.generated.ts');

const doc = load(figPath);
const { tree } = makeResolver(doc);
const symbols = new Map();
for (const n of doc.m.nodeChanges) if (n.type === 'SYMBOL' && !symbols.has(n.name)) symbols.set(n.name, n);

function find(source) {
  if (source.startsWith('add:')) {
    const name = source.slice(4);
    return symbols.get(`Icon=${name}, Component=Additional Icons`) || symbols.get(`Elements/Additional Icons/${name}/Additional Icons`);
  }
  return symbols.get(`Iconly/Regular/${source}`) || symbols.get(source);
}

const GEOMETRY = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON', 'LINE', 'ELLIPSE', 'ROUNDED_RECTANGLE', 'RECTANGLE']);
const shows = (paints) => (paints || []).some((p) => p.visible !== false && (p.opacity ?? 1) > 0);

/** The box a path's points span (control points included, so it is never too small). */
function bounds(d) {
  const nums = (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i + 1 < nums.length; i += 2) {
    box.x0 = Math.min(box.x0, nums[i]);
    box.x1 = Math.max(box.x1, nums[i]);
    box.y0 = Math.min(box.y0, nums[i + 1]);
    box.y1 = Math.max(box.y1, nums[i + 1]);
  }
  return box;
}
const within = (a, b, slack = 0.05) => a.x0 >= b.x0 - slack && a.y0 >= b.y0 - slack && a.x1 <= b.x1 + slack && a.y1 <= b.y1 + slack;

/**
 * `clip` is the outline of the mask in force: in Figma a mask clips the siblings after it. Most of
 * the kit's masks are an SVG import's page rectangle and clip nothing, so the clip is only kept on
 * a path that actually pokes outside it.
 */
function flatten(v, matrix, opacity, clip, out) {
  const n = v.p;
  if (n.visible === false || n.mask) return;
  const here = multiply(matrix, n.transform || IDENTITY);
  const alpha = opacity * (n.opacity ?? 1);
  if (GEOMETRY.has(n.type)) {
    const add = (geometry, paints) => {
      if (!shows(paints)) return;
      const paint = paints.filter((p) => p.visible !== false).pop();
      for (const g of geometry || []) {
        const d = pathData(doc, g.commandsBlob, here);
        if (!d) continue;
        const entry = { d };
        if (g.windingRule === 'ODD') entry.evenOdd = true;
        const o = +(alpha * (paint.opacity ?? 1)).toFixed(2);
        if (o < 1) entry.opacity = o;
        if (clip && !within(bounds(d), bounds(clip))) entry.clip = clip;
        out.push(entry);
      }
    };
    add(n.fillGeometry, n.fillPaints);
    if (n.strokeWeight) add(n.strokeGeometry, n.strokePaints);
    // A boolean operation's outline is already the result; its operands are not drawn.
    if (n.type === 'BOOLEAN_OPERATION') return;
  }
  let mask = clip;
  for (const kid of v.kids) {
    const k = kid.p;
    if (k.mask && k.visible !== false) {
      const m = multiply(here, k.transform || IDENTITY);
      mask = (k.fillGeometry || []).map((g) => pathData(doc, g.commandsBlob, m)).join('') || mask;
      continue;
    }
    flatten(kid, here, alpha, mask, out);
  }
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const missing = [];
const icons = {};
for (const [name, source] of Object.entries(manifest)) {
  const symbol = find(source);
  if (!symbol) {
    missing.push(`${name} ← ${source}`);
    continue;
  }
  const paths = [];
  const root = tree(symbol);
  let mask = null;
  for (const kid of root.kids) {
    if (kid.p.mask && kid.p.visible !== false) {
      mask = (kid.p.fillGeometry || []).map((g) => pathData(doc, g.commandsBlob, kid.p.transform || IDENTITY)).join('') || mask;
      continue;
    }
    flatten(kid, IDENTITY, 1, mask, paths);
  }
  if (!paths.length) {
    missing.push(`${name} ← ${source} (no outlines)`);
    continue;
  }
  icons[name] = { size: Math.round(symbol.size.x), paths };
}
if (missing.length) {
  console.error('Not exported:\n  ' + missing.join('\n  '));
  process.exitCode = 1;
}

const body = Object.entries(icons)
  .map(([name, icon]) => `  ${name}: { size: ${icon.size}, paths: ${JSON.stringify(icon.paths)} },`)
  .join('\n');
fs.writeFileSync(
  outPath,
  `// Generated by tools/wireframes/icons.js from the TrackFit UI kit (Iconly and the kit's additional
// icons). Do not edit: change tools/wireframes/trackfit.icons.json and run the tool again.

export type IconPath = { d: string; evenOdd?: boolean; opacity?: number; clip?: string };
export type IconShape = { size: number; paths: readonly IconPath[] };

export const iconData = {
${body}
} satisfies Record<string, IconShape>;

export type IconName = keyof typeof iconData;
`,
);
console.log(`${Object.keys(icons).length} icons → ${path.relative(process.cwd(), outPath)} (${Math.round(fs.statSync(outPath).size / 1024)} KB)`);
