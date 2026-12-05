/**
 * Back-of-card layout. Backs are ALWAYS landscape (orientation applies to the front only).
 * The message, sign-off and footer stay clear of each provider's address and franking zones.
 * All back coordinates are millimetres from the top-left of the FULL-BLEED canvas.
 */
import { LIMITS, PRINT_PROFILES, profilePixelSize, type FontId, type PrintProfile } from "@/core/constants";
import type { Address } from "@/core/schemas";
import { FAMILY, MESSAGE_FONTS, metrics, type Family, type MessageFace } from "./fonts";
import { capHeight, esc, textBlock, textWidth, wrap } from "./text";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Boundaries in pixels on the full-bleed landscape canvas at 300 dpi. */
const BACK_ZONES: Record<PrintProfile, { rightFrom: number; bottomFrom?: number }> = {
  // Task 5 measured the address zone on print.one's A6 guide.
  printone_a6: { rightFrom: 1053, bottomFrom: 1041 },
  // print.one's Deutsche Post overlay (DE preview PDF, page 2, vector rects on the 154 × 111 mm canvas):
  // white from x = 77.0 mm at full height, a full-width band from y = 92.0 mm, and an address box from
  // x = 64.8 mm (765 px) for y = 38.0–97.0 mm. As for NL, the zone starts at the overlay edge and the gutter
  // is the safety margin: the divider ends 3 mm and the text 6 mm before the box. The column runs full height.
  printone_a6_de: { rightFrom: 765, bottomFrom: 1041 },
  // Lob: 3.2835 in wide, inset 0.15 in from the right trim edge plus 0.125 in bleed.
  lob_4x6: { rightFrom: 807 },
  // Stannp: A6 PDF, page 2. Reserve the full column starting 76.8 mm into the canvas.
  stannp_a6: { rightFrom: 907 },
};

/** Margins of the message column, in mm. */
export const BACK_MARGINS = {
  left: 8, // from the trim edge
  top: 10, // from the trim edge
  gutter: 6, // between the message column and the zone (the divider sits in the middle)
  aboveStrip: 2.5, // between the footer baseline and the bottom strip
};

/** Typographic constants of the back (mm unless noted). */
export const BACK_STYLE = {
  ink: "#1d2633",
  fromGap: 2.2, // space between the message and the sign-off
  footerPt: 5,
  footerBand: 5, // vertical space reserved for the footer under the message column
  footerText: "sendchristmaspostcard.com",
  footerInk: "#8b929a",
  accentRule: { w: 9, h: 0.6, gapAbove: 4 }, // short design-colour rule above the message
  divider: "#d6d9dd",
};

export const PT_MM = 25.4 / 72;

export interface BackGeometry {
  /** Full-bleed canvas in mm. */
  canvas: { w: number; h: number };
  bleed: number;
  zoneX: number;
  bottom: number;
  message: Rect;
}

export function backGeometry(profile: PrintProfile): BackGeometry {
  const { dpi, bleedMm } = PRINT_PROFILES[profile];
  const px = profilePixelSize(profile, "landscape");
  const mmPerPx = 25.4 / dpi;
  const canvas = { w: px.width * mmPerPx, h: px.height * mmPerPx };
  const zone = BACK_ZONES[profile];
  const zoneX = zone.rightFrom * mmPerPx;
  const bottom = zone.bottomFrom ? zone.bottomFrom * mmPerPx : canvas.h - bleedMm - 5;
  const x = bleedMm + BACK_MARGINS.left;
  const y = bleedMm + BACK_MARGINS.top;
  return {
    canvas, bleed: bleedMm, zoneX, bottom,
    message: {
      x,
      y,
      w: zoneX - BACK_MARGINS.gutter - x,
      h: bottom - BACK_MARGINS.aboveStrip - BACK_STYLE.footerBand - y,
    },
  };
}

/* ------------------------------------------------------------------------------------------------
 * Message sanitising
 * ---------------------------------------------------------------------------------------------- */

// Bidi embeddings/overrides/isolates and marks, zero-width chars, BOM, C0/C1 controls except "\n".
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\u061C\uFEFF\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
const IGNORABLE = new Set([0xfe0e, 0xfe0f]);
const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

export function sanitize(text: string, family: Family): { text: string; unsupported: string[] } {
  const m = metrics(family);
  const normalised = text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  const unsupported: string[] = [];
  let out = "";
  for (const { segment } of segmenter.segment(normalised)) {
    if (segment === "\n") {
      out += "\n";
      continue;
    }
    // Bidi/zero-width characters on their own are removed silently.
    const visible = segment.replace(INVISIBLE, "");
    if (!visible) continue;
    const cps = [...visible].map((c) => c.codePointAt(0)!).filter((cp) => !IGNORABLE.has(cp));
    const ok = cps.length > 0 && cps.every((cp) => cp === 0x20 || m.has(cp));
    if (ok) out += String.fromCodePoint(...cps);
    else if (!unsupported.includes(segment)) unsupported.push(segment);
  }
  const cleaned = out
    .split("\n")
    .map((l) => l.replace(/ {2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: cleaned, unsupported };
}

/* ------------------------------------------------------------------------------------------------
 * Message fitting
 * ---------------------------------------------------------------------------------------------- */

export interface MessageLayout {
  /** The face the message is set in: the first of the font's faces that has every character. */
  face: MessageFace;
  fits: boolean;
  sizePt: number;
  lines: string[];
  fromLines: string[];
  maxLines: number;
  unsupported: string[];
  box: Rect;
}

const STEP_PT = 0.25;

const missingLetters = (unsupported: string[]) => unsupported.filter((g) => /\p{L}/u.test(g)).length;

/**
 * Sanitise the message and sign-off in the first of the font's faces that has every letter in them. Only
 * letters move the text to another face: an emoji or symbol no face has is dropped and reported, and one
 * that a later face happens to have is not worth changing typeface for. When no face has every letter
 * (a script none of them covers), the face missing the fewest wins, earliest first.
 */
function pickFace(font: FontId, message: string, from: string) {
  let best: { face: MessageFace; msg: ReturnType<typeof sanitize>; from: ReturnType<typeof sanitize>; unsupported: string[]; missing: number } | undefined;
  for (const face of MESSAGE_FONTS[font]) {
    const m = sanitize(message, face.family);
    const f = sanitize(from, face.family);
    const unsupported = [...m.unsupported, ...f.unsupported.filter((u) => !m.unsupported.includes(u))];
    const missing = missingLetters(unsupported);
    if (!best || missing < best.missing) best = { face, msg: m, from: f, unsupported, missing };
    if (missing === 0) break;
  }
  return best!;
}

export function layoutMessage(input: { message: string; from?: string; font: FontId }, box: Rect): MessageLayout {
  const { face: f, msg, from, unsupported } = pickFace(
    input.font,
    input.message.slice(0, LIMITS.maxMessageChars * 2),
    (input.from ?? "").slice(0, LIMITS.maxFromChars * 2),
  );
  const fromText = from.text.replace(/\n+/g, " ");

  const attempt = (pt: number) => {
    const size = pt * PT_MM;
    const lineAdvance = size * f.lineHeight;
    const wordSpacing = (f.wordSpacing ?? 0) * size;
    const lines = msg.text ? wrap(f.family, msg.text, size, box.w, 0, wordSpacing) : [];
    const fromLines = fromText ? wrap(f.family, fromText, size, box.w, 0, wordSpacing) : [];
    const first = capHeight(f.family, size);
    // Height used: first cap height + (n-1) advances + descender room, then the sign-off block.
    const descent = (Math.abs(metrics(f.family).descender) / metrics(f.family).unitsPerEm) * size;
    const msgH = lines.length ? first + (lines.length - 1) * lineAdvance + descent : 0;
    const fromH = fromLines.length ? BACK_STYLE.fromGap + first + (fromLines.length - 1) * lineAdvance + descent : 0;
    const height = msgH + fromH;
    // Total message + sign-off lines that fit at this size (the sign-off costs one extra gap).
    const extra = fromLines.length ? BACK_STYLE.fromGap + descent : 0;
    const maxLines = Math.max(0, Math.floor((box.h - extra - first - descent) / lineAdvance) + 1);
    return { size, pt, lines, fromLines, fits: height <= box.h, maxLines };
  };

  let last = attempt(f.minPt);
  for (let pt = f.maxPt; pt >= f.minPt - 1e-9; pt -= STEP_PT) {
    const a = attempt(pt);
    if (a.fits) {
      last = a;
      break;
    }
  }
  return {
    face: f,
    fits: last.fits,
    sizePt: last.pt,
    lines: last.lines,
    fromLines: last.fromLines,
    maxLines: last.maxLines,
    unsupported,
    box,
  };
}

/* ------------------------------------------------------------------------------------------------
 * Back SVG (mm user units on the full-bleed canvas)
 * ---------------------------------------------------------------------------------------------- */

export interface BackOptions {
  geometry: BackGeometry;
  layout: MessageLayout;
  accent: string;
  recipient?: Address;
  purpose: "preview" | "print";
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** The recipient block on preview backs, in the order the destination's post expects. */
export function addressLines(recipient: Address): string[] {
  const { city = "", state = "", postalCode = "" } = recipient;
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
  let place: string[];
  if (recipient.country === "US" || recipient.country === "CA") place = [join(city && state ? `${city},` : city, state, postalCode)];
  else if (recipient.country === "AU") place = [join(city.toUpperCase(), state, postalCode)];
  else if (recipient.country === "GB" || recipient.country === "IE") place = [city, state, postalCode];
  else place = [join(postalCode, city), state];
  return [recipient.name, recipient.line1, recipient.line2, ...place, (regionNames.of(recipient.country) ?? recipient.country).toUpperCase()]
    .filter((l): l is string => !!l && l.trim().length > 0);
}

export function backContent(o: BackOptions): string {
  const g = o.geometry;
  const L = o.layout;
  const f = L.face;
  const box = L.box;
  const size = L.sizePt * PT_MM;
  const adv = size * f.lineHeight;
  const parts: string[] = [`<rect x="0" y="0" width="${g.canvas.w}" height="${g.canvas.h}" fill="#ffffff"/>`];

  // Divider in the gutter between the message column and the zone.
  const dx = g.zoneX - BACK_MARGINS.gutter / 2;
  parts.push(
    `<line x1="${dx.toFixed(2)}" y1="${(box.y - 1).toFixed(2)}" x2="${dx.toFixed(2)}" y2="${(g.bottom - BACK_MARGINS.aboveStrip).toFixed(2)}" stroke="${BACK_STYLE.divider}" stroke-width="0.25"/>`,
  );

  // Design accent: a short rule above the message.
  const r = BACK_STYLE.accentRule;
  parts.push(`<rect x="${box.x}" y="${box.y - r.gapAbove - r.h}" width="${r.w}" height="${r.h}" rx="${r.h / 2}" fill="${o.accent}"/>`);

  let y = box.y + capHeight(f.family, size);
  if (L.lines.length) {
    parts.push(textBlock({ family: f.family, lines: L.lines, size, x: box.x, y, lineHeight: f.lineHeight, wordSpacing: f.wordSpacing, fill: BACK_STYLE.ink }));
    const descent = (Math.abs(metrics(f.family).descender) / metrics(f.family).unitsPerEm) * size;
    y += (L.lines.length - 1) * adv + descent + BACK_STYLE.fromGap + capHeight(f.family, size);
  }
  if (L.fromLines.length) {
    parts.push(textBlock({ family: f.family, lines: L.fromLines, size, x: box.x, y, lineHeight: f.lineHeight, wordSpacing: f.wordSpacing, fill: BACK_STYLE.ink }));
  }

  // Footer, above the bottom strip and left of the zone.
  const footerSize = Math.min(BACK_STYLE.footerPt * PT_MM, box.w / textWidth(FAMILY.inter, BACK_STYLE.footerText, 1));
  parts.push(
    textBlock({
      family: FAMILY.inter,
      lines: [BACK_STYLE.footerText],
      size: footerSize,
      x: box.x,
      y: g.bottom - BACK_MARGINS.aboveStrip,
      lineHeight: 1,
      fill: BACK_STYLE.footerInk,
    }),
  );

  if (o.purpose === "preview") parts.push(addressPreview(g, o.accent, o.recipient));
  return parts.join("");
}

/** Preview-only: a stamp mock-up and the recipient address inside the reserved zone. */
function addressPreview(g: BackGeometry, accent: string, recipient?: Address): string {
  const parts: string[] = [];
  const right = g.canvas.w - g.bleed;
  const top = g.bleed;
  const sw = 18;
  const sh = sw * 1.2;
  const sx = right - 6 - sw;
  const sy = top + 6;
  const perf = sw / 12;
  const holes: string[] = [];
  for (let i = 0; i <= 12; i++) {
    holes.push(`<circle cx="${sx + i * perf}" cy="${sy}" r="${perf * 0.32}"/><circle cx="${sx + i * perf}" cy="${sy + sh}" r="${perf * 0.32}"/>`);
  }
  const rows = Math.round(sh / perf);
  for (let i = 0; i <= rows; i++) {
    holes.push(`<circle cx="${sx}" cy="${sy + (i * sh) / rows}" r="${perf * 0.32}"/><circle cx="${sx + sw}" cy="${sy + (i * sh) / rows}" r="${perf * 0.32}"/>`);
  }
  const ix = sx + sw * 0.12;
  const iy = sy + sh * 0.1;
  const iw = sw * 0.76;
  const ih = sh * 0.8;
  const cx = ix + iw / 2;
  parts.push(
    `<g><rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="#f7f4ee" stroke="#e4ded2" stroke-width="0.15"/>`,
    `<g fill="#ffffff">${holes.join("")}</g>`,
    `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" fill="${accent}"/>`,
    `<path d="M${cx} ${iy + ih * 0.16} L${cx + iw * 0.26} ${iy + ih * 0.58} L${cx + iw * 0.1} ${iy + ih * 0.58} L${cx + iw * 0.3} ${iy + ih * 0.8} L${cx - iw * 0.3} ${iy + ih * 0.8} L${cx - iw * 0.1} ${iy + ih * 0.58} L${cx - iw * 0.26} ${iy + ih * 0.58} Z" fill="#ffffff" fill-opacity="0.9"/>`,
    `<text x="${ix + iw - 1}" y="${iy + 3}" font-family="${FAMILY.interSemi}" font-size="2.1" text-anchor="end" fill="#ffffff">2026</text></g>`,
  );
  // Postmark: a ring and wavy cancellation lines overlapping the stamp's left edge.
  const pmx = sx - 2;
  const pmy = sy + sh * 0.55;
  parts.push(`<circle cx="${pmx}" cy="${pmy}" r="${sw * 0.42}" fill="none" stroke="#5b6470" stroke-opacity="0.55" stroke-width="0.3"/>`);
  for (let i = 0; i < 4; i++) {
    const yy = pmy - sw * 0.33 + i * sw * 0.22;
    let d = `M${pmx - sw * 1.2} ${yy}`;
    for (let k = 0; k < 5; k++) d += ` q ${sw * 0.12} -1.1 ${sw * 0.24} 0 t ${sw * 0.24} 0`;
    parts.push(`<path d="${d}" fill="none" stroke="#5b6470" stroke-opacity="0.45" stroke-width="0.28"/>`);
  }

  if (recipient) {
    const lines = addressLines(recipient);
    const ax = g.zoneX + 5;
    const aw = right - 5 - ax;
    const widest = Math.max(...lines.map((l) => textWidth(FAMILY.inter, l, 1)));
    const size = Math.min(9 * PT_MM, aw / widest);
    const adv = size * 1.5;
    const blockH = (lines.length - 1) * adv;
    const first = Math.max(sy + sh + 10, (sy + sh + g.bottom) / 2 - blockH / 2);
    for (let i = 0; i < lines.length; i++) {
      const ly = first + i * adv + size * 0.42;
      parts.push(`<line x1="${ax}" y1="${ly.toFixed(2)}" x2="${right - 5}" y2="${ly.toFixed(2)}" stroke="#e3e6ea" stroke-width="0.2"/>`);
    }
    parts.push(
      `<text font-family="${FAMILY.interSemi}" font-size="${size.toFixed(2)}" fill="${BACK_STYLE.ink}"><tspan x="${ax}" y="${first.toFixed(2)}">${esc(lines[0])}</tspan></text>`,
      textBlock({ family: FAMILY.inter, lines: lines.slice(1), size, x: ax, y: first + adv, lineHeight: 1.5, fill: BACK_STYLE.ink }),
    );
  }
  return parts.join("");
}
