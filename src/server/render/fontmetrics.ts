/**
 * Minimal TrueType metrics reader: cmap (formats 4 and 12), hmtx advances, head/hhea/OS2 vertical metrics.
 * Enough for deterministic line wrapping and glyph-coverage checks without a shaping engine.
 * Kerning is ignored, which slightly over-estimates widths (the safe direction for fitting).
 */

export interface FontMetrics {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  capHeight: number;
  xHeight: number;
  has(codePoint: number): boolean;
  /** Advance width in font units; 0 for unmapped code points. */
  advance(codePoint: number): number;
}

export function parseFont(buf: Buffer): FontMetrics {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const numTables = dv.getUint16(4);
  const tables: Record<string, { offset: number; length: number }> = {};
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    const tag = String.fromCharCode(dv.getUint8(rec), dv.getUint8(rec + 1), dv.getUint8(rec + 2), dv.getUint8(rec + 3));
    tables[tag] = { offset: dv.getUint32(rec + 8), length: dv.getUint32(rec + 12) };
  }
  const need = (tag: string) => {
    const t = tables[tag];
    if (!t) throw new Error(`font is missing the ${tag} table`);
    return t.offset;
  };

  const head = need("head");
  const unitsPerEm = dv.getUint16(head + 18);

  const hhea = need("hhea");
  const ascender = dv.getInt16(hhea + 4);
  const descender = dv.getInt16(hhea + 6);
  const numberOfHMetrics = dv.getUint16(hhea + 34);

  let capHeight = Math.round(unitsPerEm * 0.7);
  let xHeight = Math.round(unitsPerEm * 0.5);
  if (tables["OS/2"]) {
    const os2 = tables["OS/2"].offset;
    if (dv.getUint16(os2) >= 2) {
      xHeight = dv.getInt16(os2 + 86) || xHeight;
      capHeight = dv.getInt16(os2 + 88) || capHeight;
    }
  }

  const hmtx = need("hmtx");
  const advances = new Uint16Array(numberOfHMetrics);
  for (let i = 0; i < numberOfHMetrics; i++) advances[i] = dv.getUint16(hmtx + i * 4);
  const lastAdvance = advances[numberOfHMetrics - 1] ?? 0;

  const glyphOf = readCmap(dv, need("cmap"));
  const cache = new Map<number, number>();
  const glyph = (cp: number) => {
    let g = cache.get(cp);
    if (g === undefined) {
      g = glyphOf(cp);
      cache.set(cp, g);
    }
    return g;
  };

  return {
    unitsPerEm,
    ascender,
    descender,
    capHeight,
    xHeight,
    has: (cp) => glyph(cp) !== 0,
    advance: (cp) => {
      const g = glyph(cp);
      if (g === 0) return 0;
      return g < numberOfHMetrics ? advances[g] : lastAdvance;
    },
  };
}

function readCmap(dv: DataView, cmap: number): (cp: number) => number {
  const n = dv.getUint16(cmap + 2);
  let best: { offset: number; format: number } | null = null;
  for (let i = 0; i < n; i++) {
    const platform = dv.getUint16(cmap + 4 + i * 8);
    const encoding = dv.getUint16(cmap + 6 + i * 8);
    const offset = cmap + dv.getUint32(cmap + 8 + i * 8);
    const format = dv.getUint16(offset);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode) continue;
    if (format === 12) best = { offset, format };
    else if (format === 4 && !best) best = { offset, format };
  }
  if (!best) throw new Error("font has no unicode cmap");
  const { offset } = best;

  if (best.format === 12) {
    const groups = dv.getUint32(offset + 12);
    const starts = new Uint32Array(groups);
    const ends = new Uint32Array(groups);
    const glyphs = new Uint32Array(groups);
    for (let i = 0; i < groups; i++) {
      const g = offset + 16 + i * 12;
      starts[i] = dv.getUint32(g);
      ends[i] = dv.getUint32(g + 4);
      glyphs[i] = dv.getUint32(g + 8);
    }
    return (cp) => {
      let lo = 0;
      let hi = groups - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (cp < starts[mid]) hi = mid - 1;
        else if (cp > ends[mid]) lo = mid + 1;
        else return glyphs[mid] + (cp - starts[mid]);
      }
      return 0;
    };
  }

  const segX2 = dv.getUint16(offset + 6);
  const segs = segX2 / 2;
  const endsAt = offset + 14;
  const startsAt = endsAt + segX2 + 2;
  const deltasAt = startsAt + segX2;
  const rangesAt = deltasAt + segX2;
  return (cp) => {
    if (cp > 0xffff) return 0;
    for (let i = 0; i < segs; i++) {
      const end = dv.getUint16(endsAt + i * 2);
      if (cp > end) continue;
      const start = dv.getUint16(startsAt + i * 2);
      if (cp < start) return 0;
      const delta = dv.getInt16(deltasAt + i * 2);
      const rangeOffset = dv.getUint16(rangesAt + i * 2);
      if (rangeOffset === 0) return (cp + delta) & 0xffff;
      const addr = rangesAt + i * 2 + rangeOffset + (cp - start) * 2;
      const g = dv.getUint16(addr);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
}
