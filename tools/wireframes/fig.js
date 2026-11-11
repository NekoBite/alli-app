/**
 * Reads a Figma .fig export: a zip holding canvas.fig, which is "fig-kiwi" + version + chunks
 * (a deflated kiwi schema, then the deflated or zstd'd message), plus images/<sha1> for every
 * raster fill. Returns the decoded message, a parent→children index, a node index and a reader for
 * the embedded images. No network, no Figma API.
 */
const crypto = require('crypto');
const fs = require('fs');
const zlib = require('zlib');
const kiwi = require('kiwi-schema');
const fzstd = require('fzstd');

/**
 * Minimal zip reader over the central directory (local headers may defer sizes to a data
 * descriptor, so they cannot be trusted). Returns name → { method, size, start }.
 */
function zipIndex(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  if (eocd < 0) return null;
  const entries = buf.readUInt16LE(eocd + 10);
  let o = buf.readUInt32LE(eocd + 16);
  const index = new Map();
  for (let i = 0; i < entries; i += 1) {
    const method = buf.readUInt16LE(o + 10);
    const size = buf.readUInt32LE(o + 20);
    const nameLen = buf.readUInt16LE(o + 28);
    const extraLen = buf.readUInt16LE(o + 30);
    const commentLen = buf.readUInt16LE(o + 32);
    const local = buf.readUInt32LE(o + 42);
    const name = buf.subarray(o + 46, o + 46 + nameLen).toString();
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    index.set(name, { method, size, start });
    o += 46 + nameLen + extraLen + commentLen;
  }
  return index;
}

function zipRead(buf, entry) {
  const data = buf.subarray(entry.start, entry.start + entry.size);
  return entry.method === 0 ? data : zlib.inflateRawSync(data);
}

const id = (g) => (g ? `${g.sessionID}:${g.localID}` : null);

function load(figPath) {
  const buf = fs.readFileSync(figPath);
  let canvas = buf;
  let zip = null;
  if (buf.subarray(0, 8).toString() !== 'fig-kiwi') {
    zip = zipIndex(buf);
    if (!zip || !zip.has('canvas.fig')) throw new Error('Not a .fig: ' + figPath);
    canvas = zipRead(buf, zip.get('canvas.fig'));
  }
  let o = 12;
  const chunks = [];
  while (o < canvas.length) {
    const n = canvas.readUInt32LE(o);
    chunks.push(canvas.subarray(o + 4, o + 4 + n));
    o += 4 + n;
  }
  const un = (c) => {
    try {
      return zlib.inflateRawSync(c);
    } catch {
      return Buffer.from(fzstd.decompress(c));
    }
  };
  const schema = kiwi.compileSchema(kiwi.decodeBinarySchema(un(chunks[0])));
  const m = schema.decodeMessage(un(chunks[1]));
  /** Children by parent id, in layer order. */
  const K = {};
  /** Every node by id. */
  const N = {};
  for (const n of m.nodeChanges) {
    N[id(n.guid)] = n;
    const p = id(n.parentIndex && n.parentIndex.guid);
    if (p) (K[p] = K[p] || []).push(n);
  }
  for (const k in K) K[k].sort((a, b) => (a.parentIndex.position < b.parentIndex.position ? -1 : 1));

  /** The bytes of an embedded image, by the hex of the hash a paint carries; null if absent. */
  const image = (hash) => {
    const entry = zip && zip.get('images/' + hash);
    return entry ? zipRead(buf, entry) : null;
  };
  const sha256 = () => crypto.createHash('sha256').update(buf).digest('hex');
  return { m, K, N, id, image, sha256 };
}

/** The hex hash of an IMAGE paint, as used for the file name under images/. */
const imageHash = (paint) => (paint && paint.image && paint.image.hash ? Buffer.from(paint.image.hash).toString('hex') : null);

module.exports = { load, id, imageHash };
