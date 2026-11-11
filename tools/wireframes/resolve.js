/**
 * Turns the raw node list into what Figma would draw.
 *
 * A .fig stores a component once (a SYMBOL) and every use of it as an INSTANCE with no children:
 * only the differences are kept, as `symbolOverrides` (properties) and `derivedSymbolData`
 * (the laid-out sizes, positions and outlines), each addressed by a path of node ids that crosses
 * one nested instance per step. Colours are usually bound to a variable whose value depends on the
 * mode a page sets (Light / Dark). `tree()` expands both, so a renderer can walk plain nodes.
 */
const { id } = require('./fig');

/** Properties that belong to a master as a node, not to what an instance of it looks like. */
const IDENTITY = new Set(['guid', 'parentIndex', 'type', 'name', 'phase', 'size', 'transform', 'visible', 'locked']);

function index(list) {
  const map = new Map();
  for (const entry of list || []) {
    const guids = entry.guidPath && entry.guidPath.guids;
    if (guids && guids.length) map.set(guids.map(id).join('/'), entry);
  }
  return map;
}

function makeResolver(doc) {
  const { K, N } = doc;

  /** The variable modes in force at a node: the nearest ancestor's choice per variable set. */
  function modesAt(node) {
    const modes = new Set();
    const seen = new Set();
    for (let p = node; p; p = N[id(p.parentIndex && p.parentIndex.guid)]) {
      for (const e of (p.variableModeBySetMap && p.variableModeBySetMap.entries) || []) {
        const set = id(e.variableSetID && e.variableSetID.guid);
        if (seen.has(set)) continue;
        seen.add(set);
        modes.add(id(e.variableModeID));
      }
    }
    return modes;
  }

  /** A paint's colour with its variable binding followed through aliases for the given modes. */
  function colorOf(paint, modes) {
    let alias = paint.colorVar && paint.colorVar.value && paint.colorVar.value.alias;
    for (let hops = 0; alias && hops < 8; hops += 1) {
      const variable = N[id(alias.guid)];
      const entries = (variable && variable.variableDataValues && variable.variableDataValues.entries) || [];
      const entry = entries.find((e) => modes && modes.has(id(e.modeID))) || entries[0];
      const value = entry && entry.variableData && entry.variableData.value;
      if (!value) break;
      if (value.colorValue) return value.colorValue;
      alias = value.alias;
    }
    return paint.color;
  }

  /**
   * `layers` are the instances being expanded, outermost first; each holds its overrides and the
   * path prefix that leads from it to the node being built.
   */
  function build(node, ctx) {
    let p = node;
    const g = id(node.guid);
    for (let i = ctx.layers.length - 1; i >= 0; i -= 1) {
      const layer = ctx.layers[i];
      const ov = layer.ov.get(layer.prefix + g);
      const dv = layer.dv.get(layer.prefix + g);
      if (!ov && !dv) continue;
      if (p === node) p = { ...node };
      // The outer instance is applied last, so it wins over what a nested one set.
      if (ov) Object.assign(p, ov);
      if (dv) {
        for (const key of ['size', 'transform', 'fillGeometry', 'strokeGeometry']) if (dv[key]) p[key] = dv[key];
        if (dv.textData) p.derivedTextData = dv.textData;
      }
    }
    for (const ref of node.componentPropRefs || []) {
      const value = ctx.assign.get(id(ref.defID));
      if (!value) continue;
      if (p === node) p = { ...node };
      if (ref.componentPropNodeField === 'VISIBLE' && value.boolValue != null) p.visible = value.boolValue;
      if (ref.componentPropNodeField === 'TEXT_DATA' && value.textValue) p.textData = value.textValue;
      if (ref.componentPropNodeField === 'OVERRIDDEN_SYMBOL_ID' && value.guidValue) p.overriddenSymbolID = value.guidValue;
    }

    if (p.type === 'INSTANCE' && p.symbolData && p.symbolData.symbolID) {
      const masterId = id(p.overriddenSymbolID || p.symbolData.symbolID);
      const master = N[masterId];
      if (!master) return { p, kids: [] };
      const layers = ctx.layers.map((layer) => ({ ...layer, prefix: layer.prefix + g + '/' }));
      layers.push({ ov: index(p.symbolData.symbolOverrides), dv: index(p.derivedSymbolData), prefix: '' });
      const assign = new Map(ctx.assign);
      for (const a of p.componentPropAssignments || []) assign.set(id(a.defID), a.value);
      const look = {};
      for (const key in master) if (!IDENTITY.has(key)) look[key] = master[key];
      return { p: { ...look, ...p }, kids: (K[masterId] || []).map((c) => build(c, { layers, assign })) };
    }
    return { p, kids: (K[g] || []).map((c) => build(c, ctx)) };
  }

  /** The expanded tree under a node: `{ p: properties, kids: [...] }`. */
  const tree = (node) => build(node, { layers: [], assign: new Map() });

  return { tree, modesAt, colorOf };
}

module.exports = { makeResolver };
