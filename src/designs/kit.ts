/**
 * Shared drawing kit for the card art. Every design draws in "units" where the card's SHORT side
 * (including bleed) is 1000 units, so art scales identically at preview and print resolution.
 */
import { GREETINGS, type Lang, type Orientation, type PhotoFit } from "@/core/constants";

export interface PhotoInput {
  dataUri: string;
  width: number;
  height: number;
  fit: PhotoFit;
}

export interface DesignSvgOptions {
  /** Output pixel size of the full-bleed canvas. */
  width: number;
  height: number;
  /** Physical bleed expressed in the output pixels. Defaults to 3 mm at 300 dpi. */
  bleedPx?: number;
  greetingLang: Lang;
  orientation: Orientation;
  photo?: PhotoInput;
  /** Frames only: omit the greeting banner (photo fronts without greetingLang). Default true. */
  greeting?: boolean;
}

export type Design = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  kind: "design" | "frame";
  hasGreeting: boolean;
  /** Colour used for the small accents on the back of the card. */
  accent: string;
  svg(opts: DesignSvgOptions): string;
};

/** 3 mm bleed at 300 dpi, in pixels. */
const BLEED_PX = (3 / 25.4) * 300;

export interface Canvas {
  W: number;
  H: number;
  /** Bleed in units (art must run to the edge; keep text out of it). */
  bleed: number;
  /** Comfortable inset for text and key art (bleed + ~5 mm). */
  safe: number;
  shape: "landscape" | "portrait" | "square";
  cx: number;
  cy: number;
  open(defs?: string): string;
  close: string;
}

export function canvas(width: number, height: number, bleedPx = BLEED_PX): Canvas {
  const s = Math.min(width, height);
  const W = (width / s) * 1000;
  const H = (height / s) * 1000;
  const bleed = (bleedPx / s) * 1000;
  const ratio = W / H;
  const shape = ratio > 1.08 ? "landscape" : ratio < 0.92 ? "portrait" : "square";
  return {
    W,
    H,
    bleed,
    safe: bleed + 52,
    shape,
    cx: W / 2,
    cy: H / 2,
    open: (defs = "") =>
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${n(W)} ${n(H)}">${defs ? `<defs>${defs}</defs>` : ""}`,
    close: "</svg>",
  };
}

/** Format a number for SVG output. */
export function n(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

/** Deterministic PRNG (mulberry32) so every render of a design is identical. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function greeting(lang: Lang, form: "short" | "long"): string {
  return GREETINGS[lang][form];
}

/** Pick a value by card shape. */
export function by<T>(c: Canvas, v: { landscape: T; portrait: T; square: T }): T {
  return v[c.shape];
}

/** Polygon points string. */
export function pts(points: Array<[number, number]>): string {
  return points.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");
}

/** A star polygon with `points` tips. */
export function star(cx: number, cy: number, outer: number, inner: number, points = 5, rotate = -90): string {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((rotate + (i * 180) / points) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts(out);
}

/** Snowfall / starfield dots. */
export function scatter(
  seed: number,
  count: number,
  area: { x: number; y: number; w: number; h: number },
  r: [number, number],
  fill: string,
  opacity: [number, number] = [1, 1],
): string {
  const rand = rng(seed);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = area.x + rand() * area.w;
    const y = area.y + rand() * area.h;
    const rr = r[0] + rand() * (r[1] - r[0]);
    const o = opacity[0] + rand() * (opacity[1] - opacity[0]);
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(rr)}" fill="${fill}" fill-opacity="${o.toFixed(2)}"/>`);
  }
  return out.join("");
}

/** Largest rect with the photo's aspect ratio inside `box`, centred. */
export function containRect(photo: { width: number; height: number }, box: { x: number; y: number; w: number; h: number }) {
  const ar = photo.width / photo.height;
  let w = box.w;
  let h = w / ar;
  if (h > box.h) {
    h = box.h;
    w = h * ar;
  }
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export function image(href: string, r: { x: number; y: number; w: number; h: number }, attrs = ""): string {
  return `<image href="${href}" x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" preserveAspectRatio="none" ${attrs}/>`;
}
