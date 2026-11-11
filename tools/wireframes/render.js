/**
 * Renders frames of a .fig to PNG by translating nodes to absolutely positioned HTML and
 * screenshotting it in Chromium. Component instances are expanded and variable-bound colours are
 * resolved for the page's mode (resolve.js), so a kit's Light and Dark pages render as designed.
 * Frames, rectangles, ellipses, text, strokes, gradients, images and vector paths are drawn;
 * masks and blend modes are not.
 *
 *   node render.js [--fig path] [--out dir] [--match regex] [--page regex] [--types A,B]
 *                  [--scale 2] [--transparent] [prefix...]
 *
 * With no flags it renders the ALLI wireframe's sections and numbered screens, as before; bare
 * arguments are name prefixes (`node render.js 2. 6.6`).
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { load, id, imageHash } = require('./fig');
const { makeResolver } = require('./resolve');
const { IDENTITY, pathData } = require('./geom');

function parseArgs(argv) {
  const opts = { prefixes: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--transparent') opts.transparent = true;
    else if (a.startsWith('--')) opts[a.slice(2)] = argv[(i += 1)];
    else if (a) opts.prefixes.push(a);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const FIG = opts.fig || path.join(__dirname, '../../design/wireframes/ALLI_App_Wireframe.fig');
const OUT = opts.out || path.join(__dirname, 'out');
const FONT_ROOT = path.join(__dirname, '../../node_modules/@expo-google-fonts');
const CHROME = process.env.CHROME_PATH || '/opt/pw-browsers/chromium';
const SCALE = Number(opts.scale || 1);
const TYPES = new Set((opts.types || 'FRAME,SECTION').split(','));
const MATCH = opts.match ? new RegExp(opts.match) : null;
const PAGE = opts.page ? new RegExp(opts.page) : null;

const doc = load(FIG);
const { m, N } = doc;
const { tree, modesAt, colorOf } = makeResolver(doc);

const rgba = (c, op = 1) =>
  `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${((c.a ?? 1) * op).toFixed(3)})`;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const dataUris = new Map();
function imageUri(paint) {
  const hash = imageHash(paint);
  if (!hash) return null;
  if (!dataUris.has(hash)) {
    const bytes = doc.image(hash);
    const mime = bytes && bytes[0] === 0xff ? 'image/jpeg' : 'image/png';
    dataUris.set(hash, bytes ? `data:${mime};base64,${bytes.toString('base64')}` : null);
  }
  return dataUris.get(hash);
}

/** One paint as a CSS background layer. */
function paintCss(p, modes) {
  if (p.visible === false) return null;
  const op = p.opacity ?? 1;
  if (p.type === 'SOLID') {
    const c = rgba(colorOf(p, modes), op);
    return `linear-gradient(${c},${c})`;
  }
  if (p.type === 'IMAGE') {
    const uri = imageUri(p);
    if (!uri) return 'linear-gradient(#888,#888)';
    const mode = p.imageScaleMode;
    const size = mode === 'FIT' ? 'contain' : mode === 'STRETCH' ? '100% 100%' : mode === 'TILE' ? 'auto' : 'cover';
    return `url(${uri}) center/${size} ${mode === 'TILE' ? 'repeat' : 'no-repeat'}`;
  }
  if (!p.stops) return null;
  const stops = p.stops.map((s) => `${rgba(s.color, op)} ${(s.position * 100).toFixed(1)}%`).join(',');
  if (p.type === 'GRADIENT_LINEAR') {
    // The paint's matrix maps the node to gradient space; its first row gives the direction.
    const t = p.transform || IDENTITY;
    const angle = (Math.atan2(-t.m01, t.m00) * 180) / Math.PI;
    return `linear-gradient(${(90 + angle).toFixed(0)}deg,${stops})`;
  }
  if (p.type === 'GRADIENT_RADIAL') return `radial-gradient(closest-side,${stops})`;
  return null;
}

/** A paint as a flat SVG fill (gradients fall back to their first stop). */
function paintSvg(p, modes) {
  if (!p || p.visible === false) return 'none';
  if (p.type === 'SOLID') return rgba(colorOf(p, modes), p.opacity ?? 1);
  if (p.stops) return rgba(p.stops[0].color, p.opacity ?? 1);
  return 'none';
}

const FAMILIES = {
  Urbanist: "'Urbanist'",
  'Space Grotesk': "'Space Grotesk'",
  Inter: "'Inter'",
  'JetBrains Mono': "'JetBrains Mono'",
};
const weightOf = (style = '') =>
  /Black|Extra ?Bold/.test(style) ? 800 : /Semi ?Bold/.test(style) ? 600 : /Bold/.test(style) ? 700 : /Medium/.test(style) ? 500 : 400;

const GEOMETRY = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON', 'LINE']);

function draw(v, modes, root) {
  const n = v.p;
  // A mask clips its later siblings; kit icons carry one per glyph (an SVG import's clip rect), and
  // drawing it would paint a black box over the glyph.
  if (n.visible === false || n.mask) return '';
  const t = root ? IDENTITY : n.transform || IDENTITY;
  const w = (n.size && n.size.x) || 0;
  const h = (n.size && n.size.y) || 0;
  let st = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;transform:matrix(${t.m00},${t.m10},${t.m01},${t.m11},${t.m02},${t.m12});transform-origin:0 0;`;
  if (n.opacity != null && n.opacity < 1) st += `opacity:${n.opacity};`;
  const fills = (n.fillPaints || []).filter((p) => p.visible !== false);
  const strokes = (n.strokePaints || []).filter((p) => p.visible !== false);

  if (n.type === 'TEXT') {
    const lh = n.lineHeight;
    const lineHeight =
      !lh ? 'normal' : lh.units === 'PIXELS' ? lh.value + 'px' : lh.units === 'RAW' ? lh.value : lh.value / 100;
    const ls = n.letterSpacing;
    const spacing = !ls ? 0 : ls.units === 'PERCENT' ? ls.value / 100 + 'em' : (ls.value || 0) + 'px';
    const align = (n.textAlignHorizontal || 'LEFT').toLowerCase();
    const vertical = n.textAlignVertical === 'CENTER' ? 'center' : n.textAlignVertical === 'BOTTOM' ? 'flex-end' : 'flex-start';
    const family = n.fontName && n.fontName.family;
    st += `display:flex;flex-direction:column;justify-content:${vertical};color:${fills[0] ? paintSvg(fills[0], modes) : 'transparent'};`;
    st += `font-family:${FAMILIES[family] || `'${family}'`},system-ui,sans-serif;font-size:${n.fontSize}px;font-weight:${weightOf(n.fontName && n.fontName.style)};`;
    st += `line-height:${lineHeight};letter-spacing:${spacing};text-align:${align === 'justified' ? 'justify' : align};`;
    st += `white-space:${n.textAutoResize === 'WIDTH_AND_HEIGHT' ? 'pre' : 'pre-wrap'};`;
    if (n.textCase === 'UPPER') st += 'text-transform:uppercase;';
    if (n.textDecoration === 'UNDERLINE') st += 'text-decoration:underline;';
    return `<div style="${st}"><span>${esc((n.textData && n.textData.characters) || '')}</span></div>`;
  }

  const arc = n.type === 'ELLIPSE' && n.arcData && (n.arcData.endingAngle - n.arcData.startingAngle < 6.28 || n.arcData.innerRadius > 0);
  if (GEOMETRY.has(n.type) || arc) {
    let svg = `<svg width="${w}" height="${h}" style="position:absolute;overflow:visible">`;
    for (const g of n.fillGeometry || []) {
      svg += `<path d="${pathData(doc, g.commandsBlob)}" fill="${paintSvg(fills[fills.length - 1], modes)}" fill-rule="${g.windingRule === 'ODD' ? 'evenodd' : 'nonzero'}"/>`;
    }
    for (const g of n.strokeGeometry || []) {
      svg += `<path d="${pathData(doc, g.commandsBlob)}" fill="${paintSvg(strokes[strokes.length - 1], modes)}" fill-rule="${g.windingRule === 'ODD' ? 'evenodd' : 'nonzero'}"/>`;
    }
    return `<div style="${st}">${svg}</svg></div>`;
  }

  const layers = fills.map((p) => paintCss(p, modes)).filter(Boolean);
  if (layers.length) st += `background:${layers.reverse().join(',')};`;
  const radius =
    n.type === 'ELLIPSE'
      ? '50%'
      : n.rectangleCornerRadiiIndependent
        ? `${n.rectangleTopLeftCornerRadius || 0}px ${n.rectangleTopRightCornerRadius || 0}px ${n.rectangleBottomRightCornerRadius || 0}px ${n.rectangleBottomLeftCornerRadius || 0}px`
        : (n.cornerRadius || 0) + 'px';
  st += `border-radius:${radius};`;

  const shadows = [];
  if (strokes.length && n.strokeWeight) {
    const col = paintSvg(strokes[strokes.length - 1], modes);
    if (n.borderStrokeWeightsIndependent) {
      if (n.borderTopWeight) shadows.push(`inset 0 ${n.borderTopWeight}px 0 0 ${col}`);
      if (n.borderBottomWeight) shadows.push(`inset 0 -${n.borderBottomWeight}px 0 0 ${col}`);
      if (n.borderLeftWeight) shadows.push(`inset ${n.borderLeftWeight}px 0 0 0 ${col}`);
      if (n.borderRightWeight) shadows.push(`inset -${n.borderRightWeight}px 0 0 0 ${col}`);
    } else if (n.strokeAlign === 'INSIDE' || !n.strokeAlign) {
      shadows.push(`inset 0 0 0 ${n.strokeWeight}px ${col}`);
    } else {
      st += `outline:${n.strokeWeight}px ${n.dashPattern && n.dashPattern.length ? 'dashed' : 'solid'} ${col};outline-offset:${n.strokeAlign === 'OUTSIDE' ? 0 : -n.strokeWeight / 2}px;`;
    }
  }
  for (const e of n.effects || []) {
    if (e.visible === false) continue;
    if (e.type === 'DROP_SHADOW') shadows.push(`${e.offset.x}px ${e.offset.y}px ${e.radius}px ${e.spread || 0}px ${rgba(e.color)}`);
    if (e.type === 'INNER_SHADOW') shadows.push(`inset ${e.offset.x}px ${e.offset.y}px ${e.radius}px ${e.spread || 0}px ${rgba(e.color)}`);
    if (e.type === 'LAYER_BLUR' || e.type === 'FOREGROUND_BLUR') st += `filter:blur(${e.radius / 2}px);`;
    if (e.type === 'BACKGROUND_BLUR') st += `backdrop-filter:blur(${e.radius / 2}px);`;
  }
  if (shadows.length) st += `box-shadow:${shadows.join(',')};`;
  const container = n.type === 'FRAME' || n.type === 'SYMBOL' || n.type === 'INSTANCE';
  if (container && !n.frameMaskDisabled) st += 'overflow:hidden;';

  let inner = '';
  for (const kid of v.kids) inner += draw(kid, modes, false);
  return `<div style="${st}">${inner}</div>`;
}

const FACES = [
  ['Urbanist', 'urbanist', [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold']]],
  ['Inter', 'inter', [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold']]],
  ['Space Grotesk', 'space-grotesk', [[500, 'Medium'], [600, 'SemiBold'], [700, 'Bold']]],
  ['JetBrains Mono', 'jetbrains-mono', [[400, 'Regular'], [500, 'Medium'], [700, 'Bold']]],
];
const fontCss = `<style>${FACES.flatMap(([family, dir, weights]) =>
  weights
    .map(([w, name]) => [w, path.join(FONT_ROOT, dir, `${w}${name}`, `${family.replace(/ /g, '')}_${w}${name}.ttf`)])
    .filter(([, file]) => fs.existsSync(file))
    .map(([w, file]) => `@font-face{font-family:'${family}';font-weight:${w};src:url(file://${file})}`),
).join('')}</style>`;

function html(n) {
  const background = opts.transparent ? 'transparent' : opts.background || '#120a08';
  return `<html><head>${fontCss}</head><body style="margin:0;background:${background};width:${n.size.x}px;height:${n.size.y}px;position:relative">${draw(tree(n), modesAt(n), true)}</body></html>`;
}

const pageOf = (n) => {
  let p = n;
  while (p && p.type !== 'CANVAS') p = N[id(p.parentIndex && p.parentIndex.guid)];
  return p;
};

function wanted(n) {
  if (!TYPES.has(n.type) || !n.size) return false;
  if (PAGE && !PAGE.test((pageOf(n) || {}).name || '')) return false;
  if (MATCH) return MATCH.test(n.name);
  if (opts.prefixes.length) return opts.prefixes.some((p) => n.name.startsWith(p));
  return n.type === 'SECTION' || /^\d/.test(n.name);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ deviceScaleFactor: SCALE });
  const page = await context.newPage();
  const tmp = path.join(OUT, '.frame.html');
  let count = 0;
  for (const n of m.nodeChanges) {
    if (!wanted(n)) continue;
    await page.setViewportSize({ width: Math.ceil(n.size.x), height: Math.ceil(n.size.y) });
    fs.writeFileSync(tmp, html(n));
    await page.goto('file://' + tmp);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(OUT, n.name.replace(/[^\w.·-]+/g, '_') + '.png'),
      omitBackground: !!opts.transparent,
    });
    count += 1;
  }
  fs.rmSync(tmp, { force: true });
  await browser.close();
  console.log(`${count} frame(s) → ${OUT}`);
})();
