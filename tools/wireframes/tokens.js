/**
 * Writes a kit's colour tokens as JSON: every colour variable in its theme collection, resolved
 * for the Light and the Dark mode, plus the primitives they alias.
 *
 *   node tokens.js <kit.fig> [out.json]
 *
 * The app's themes (src/theme/themes.ts) are written from this file and tested against it.
 */
const fs = require('fs');
const { load, id } = require('./fig');

const figPath = process.argv[2];
if (!figPath) throw new Error('usage: node tokens.js <kit.fig> [out.json]');
const doc = load(figPath);
const { m, N } = doc;

const hex = (c) => {
  const h = [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  return c.a != null && c.a < 0.999 ? `#${h}${Math.round(c.a * 255).toString(16).padStart(2, '0').toUpperCase()}` : `#${h}`;
};

/** A variable's colour in a mode, following aliases; null when it is not a colour. */
function resolve(variable, mode, hops = 0) {
  const entries = (variable.variableDataValues && variable.variableDataValues.entries) || [];
  const entry = entries.find((e) => id(e.modeID) === mode) || entries[0];
  const value = entry && entry.variableData && entry.variableData.value;
  if (!value || hops > 8) return null;
  if (value.colorValue) return hex(value.colorValue);
  const target = value.alias && N[id(value.alias.guid)];
  return target ? resolve(target, mode, hops + 1) : null;
}

const sets = m.nodeChanges.filter((n) => n.type === 'VARIABLE_SET');
// The file's own collections come first; later sets with the same name are library copies.
const themes = sets.find((s) => (s.variableSetModes || []).some((mode) => /Light/.test(mode.name)));
const light = themes.variableSetModes.find((mode) => /Light/.test(mode.name));
const dark = themes.variableSetModes.find((mode) => /Dark/.test(mode.name));
const primitives = sets.find((s) => s.name === 'Colors');

const out = { source: { file: 'TrackFit - Step Counter & Tracker App UI Kit', sha256: doc.sha256() }, modes: { light: light.name, dark: dark.name }, primitives: {}, tokens: {} };
for (const v of m.nodeChanges) {
  if (v.type !== 'VARIABLE') continue;
  const set = id(v.variableSetID && v.variableSetID.guid);
  if (set === id(primitives.guid)) {
    const value = resolve(v, null);
    if (value) out.primitives[v.name] = value;
  } else if (set === id(themes.guid)) {
    const l = resolve(v, id(light.id));
    const d = resolve(v, id(dark.id));
    if (l && d) out.tokens[v.name] = { light: l, dark: d };
  }
}

const json = JSON.stringify(out, null, 2) + '\n';
if (process.argv[3]) fs.writeFileSync(process.argv[3], json);
else process.stdout.write(json);
