/**
 * Deterministic text measurement, wrapping and fitting on top of the bundled font metrics,
 * plus helpers that emit the matching SVG <text>. Units are whatever the caller's SVG uses.
 */
import { metrics, type Family } from "./fonts";

/** Shaping (ligatures, contextual alternates) can make real text a little wider than the sum of advances. */
const SAFETY = 1.03;

/** Width of one line. `letterSpacing` and `wordSpacing` are in the caller's units, as SVG applies them. */
export function textWidth(family: Family, text: string, size: number, letterSpacing = 0, wordSpacing = 0): number {
  const m = metrics(family);
  let units = 0;
  let n = 0;
  let spaces = 0;
  for (const ch of text) {
    units += m.advance(ch.codePointAt(0)!);
    n++;
    if (ch === " ") spaces++;
  }
  return ((units / m.unitsPerEm) * size + letterSpacing * Math.max(0, n - 1) + wordSpacing * spaces) * SAFETY;
}

/** Greedy word wrap. Honours "\n"; words wider than the line are broken between characters. */
export function wrap(family: Family, text: string, size: number, maxWidth: number, letterSpacing = 0, wordSpacing = 0): string[] {
  const out: string[] = [];
  const fits = (s: string) => textWidth(family, s, size, letterSpacing, wordSpacing) <= maxWidth;
  for (const para of text.split("\n")) {
    const words = para.split(" ").filter((w) => w.length > 0);
    if (words.length === 0) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      line = "";
      if (fits(word)) {
        line = word;
        continue;
      }
      // Hard-break an over-long word.
      let chunk = "";
      for (const ch of word) {
        if (chunk && !fits(chunk + ch)) {
          out.push(chunk);
          chunk = "";
        }
        chunk += ch;
      }
      line = chunk;
    }
    out.push(line);
  }
  return out;
}

/** Split words into exactly n lines minimising the widest line. Brute force; greetings are short. */
function balance(family: Family, words: string[], n: number): string[] | null {
  if (n > words.length) return null;
  if (n === 1) return [words.join(" ")];
  let best: string[] | null = null;
  let bestWidth = Infinity;
  const rec = (start: number, left: number, acc: string[]) => {
    if (left === 1) {
      const lines = [...acc, words.slice(start).join(" ")];
      const w = Math.max(...lines.map((l) => textWidth(family, l, 1)));
      // Prefer the bottom-heavy split when widths tie (reads more naturally).
      if (w < bestWidth - 1e-6) {
        bestWidth = w;
        best = lines;
      }
      return;
    }
    for (let end = start + 1; end <= words.length - (left - 1); end++) rec(end, left - 1, [...acc, words.slice(start, end).join(" ")]);
  };
  rec(0, n, []);
  return best;
}

export interface FitOptions {
  family: Family;
  text: string;
  width: number;
  height: number;
  maxSize: number;
  lineHeight?: number;
  letterSpacing?: number; // em fraction
  maxLines?: number;
  /** Bias towards fewer lines: a split is only chosen when it grows the size by more than this factor. */
  lineBias?: number;
}

export interface FitResult {
  size: number;
  lines: string[];
  lineHeight: number;
  letterSpacing: number;
  /** Width of the widest line at `size`. */
  width: number;
  /** Height of the block from the first cap top to the last baseline. */
  height: number;
}

/** Largest size (≤ maxSize) at which `text`, balanced over 1..maxLines lines, fits the box. */
export function fitText(o: FitOptions): FitResult {
  const lh = o.lineHeight ?? 1.1;
  const ls = o.letterSpacing ?? 0;
  const words = o.text.split(/\s+/).filter(Boolean);
  const capH = metrics(o.family).capHeight / metrics(o.family).unitsPerEm;
  let best: FitResult | null = null;
  for (let n = 1; n <= Math.min(o.maxLines ?? 3, words.length); n++) {
    const lines = balance(o.family, words, n);
    if (!lines) continue;
    const w1 = Math.max(...lines.map((l) => textWidth(o.family, l, 1, ls)));
    const blockH1 = capH + (n - 1) * lh;
    const size = Math.min(o.maxSize, o.width / w1, o.height / blockH1);
    const bias = o.lineBias ?? 1.12;
    if (!best || size > best.size * bias) {
      best = { size, lines, lineHeight: lh, letterSpacing: ls, width: w1 * size, height: blockH1 * size };
    }
  }
  if (!best) throw new Error("fitText: empty text");
  return best;
}

export function capHeight(family: Family, size: number): number {
  const m = metrics(family);
  return (m.capHeight / m.unitsPerEm) * size;
}

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export interface TextBlockOptions {
  family: Family;
  lines: string[];
  size: number;
  x: number;
  /** Baseline of the first line. */
  y: number;
  lineHeight: number;
  anchor?: "start" | "middle" | "end";
  fill?: string;
  letterSpacing?: number; // em fraction
  wordSpacing?: number; // em fraction
  attrs?: string;
}

export function textBlock(o: TextBlockOptions): string {
  const ls =
    (o.letterSpacing ? ` letter-spacing="${(o.letterSpacing * o.size).toFixed(2)}"` : "") +
    (o.wordSpacing ? ` word-spacing="${(o.wordSpacing * o.size).toFixed(2)}"` : "");
  const tspans = o.lines
    .map((l, i) => `<tspan x="${o.x.toFixed(2)}" y="${(o.y + i * o.lineHeight * o.size).toFixed(2)}">${esc(l)}</tspan>`)
    .join("");
  return `<text font-family="${o.family}" font-size="${o.size.toFixed(2)}" text-anchor="${o.anchor ?? "start"}" fill="${o.fill ?? "#000"}"${ls}${o.attrs ? " " + o.attrs : ""}>${tspans}</text>`;
}

/** Fit text into a box and emit it centred (horizontally per `anchor`, vertically on cap-height). */
export function fittedText(
  o: FitOptions & { x: number; y: number; anchor?: "start" | "middle" | "end"; fill?: string; attrs?: string; valign?: "top" | "middle" | "bottom" },
): { svg: string; fit: FitResult } {
  const fit = fitText(o);
  const anchor = o.anchor ?? "middle";
  const tx = anchor === "middle" ? o.x + o.width / 2 : anchor === "end" ? o.x + o.width : o.x;
  const valign = o.valign ?? "middle";
  const capTop = valign === "top" ? o.y : valign === "bottom" ? o.y + o.height - fit.height : o.y + (o.height - fit.height) / 2;
  const baseline = capTop + capHeight(o.family, fit.size);
  const svg = textBlock({
    family: o.family,
    lines: fit.lines,
    size: fit.size,
    x: tx,
    y: baseline,
    lineHeight: fit.lineHeight,
    anchor,
    fill: o.fill,
    letterSpacing: fit.letterSpacing,
    attrs: o.attrs,
  });
  return { svg, fit };
}
