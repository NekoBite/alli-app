/**
 * Figma stores every outline (vector fills, outlined strokes, glyphs) as a blob of path commands:
 * one byte for the verb, then little-endian float32 coordinates.
 */
const IDENTITY = { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 };

/** a ∘ b: apply b first, then a. */
function multiply(a, b) {
  return {
    m00: a.m00 * b.m00 + a.m01 * b.m10,
    m01: a.m00 * b.m01 + a.m01 * b.m11,
    m02: a.m00 * b.m02 + a.m01 * b.m12 + a.m02,
    m10: a.m10 * b.m00 + a.m11 * b.m10,
    m11: a.m10 * b.m01 + a.m11 * b.m11,
    m12: a.m10 * b.m02 + a.m11 * b.m12 + a.m12,
  };
}

/** The SVG path data of a blob, optionally with an affine matrix baked into the coordinates. */
function pathData(doc, blobIndex, matrix, digits = 2) {
  const blob = doc.m.blobs[blobIndex];
  if (!blob) return '';
  const d = blob.bytes;
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let i = 0;
  let out = '';
  const point = () => {
    const x = view.getFloat32(i, true);
    const y = view.getFloat32(i + 4, true);
    i += 8;
    const px = matrix ? matrix.m00 * x + matrix.m01 * y + matrix.m02 : x;
    const py = matrix ? matrix.m10 * x + matrix.m11 * y + matrix.m12 : y;
    return `${+px.toFixed(digits)} ${+py.toFixed(digits)}`;
  };
  while (i < d.length) {
    const verb = d[i];
    i += 1;
    if (verb === 0) out += 'Z';
    else if (verb === 1) out += `M${point()}`;
    else if (verb === 2) out += `L${point()}`;
    else if (verb === 3) out += `Q${point()} ${point()}`;
    else if (verb === 4) out += `C${point()} ${point()} ${point()}`;
    else break;
  }
  return out;
}

module.exports = { IDENTITY, multiply, pathData };
