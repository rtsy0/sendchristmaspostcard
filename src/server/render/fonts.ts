/**
 * Bundled OFL fonts (assets/fonts, built by scripts/build-fonts.py) and their metrics.
 * Every family name maps to exactly one static file, so SVG text only needs `font-family`.
 * next.config.ts traces assets/fonts/** into the server functions.
 */
import fs from "node:fs";
import path from "node:path";
import type { FontId } from "@/core/constants";
import { parseFont, type FontMetrics } from "./fontmetrics";

export const FAMILY = {
  caveat: "Caveat Medium",
  dancing: "Dancing Script",
  frauncesText: "Fraunces Text",
  frauncesLight: "Fraunces Display Light",
  frauncesSemi: "Fraunces Display SemiBold",
  frauncesItalic: "Fraunces Display Italic",
  inter: "Inter Regular",
  interSemi: "Inter SemiBold",
  bricolage: "Bricolage ExtraBold",
  bricolageCondensed: "Bricolage Condensed",
} as const;
export type Family = (typeof FAMILY)[keyof typeof FAMILY];

const FILES: Record<Family, string> = {
  "Caveat Medium": "Caveat-Medium.ttf",
  "Dancing Script": "DancingScript[wght].ttf",
  "Fraunces Text": "FrauncesText-Regular.ttf",
  "Fraunces Display Light": "FrauncesDisplay-Light.ttf",
  "Fraunces Display SemiBold": "FrauncesDisplay-SemiBold.ttf",
  "Fraunces Display Italic": "FrauncesDisplay-Italic.ttf",
  "Inter Regular": "Inter-Regular.ttf",
  "Inter SemiBold": "Inter-SemiBold.ttf",
  "Bricolage ExtraBold": "BricolageGrotesque-ExtraBold.ttf",
  "Bricolage Condensed": "BricolageGrotesque-CondensedBold.ttf",
};

/** Message fonts on the back. Sizes in points; line height as a multiple of the size. */
export const MESSAGE_FONTS: Record<FontId, { family: Family; minPt: number; maxPt: number; lineHeight: number }> = {
  handwritten: { family: FAMILY.caveat, minPt: 10, maxPt: 20, lineHeight: 1.12 },
  script: { family: FAMILY.dancing, minPt: 9, maxPt: 17, lineHeight: 1.22 },
  serif: { family: FAMILY.frauncesText, minPt: 7.5, maxPt: 14, lineHeight: 1.36 },
  print: { family: FAMILY.inter, minPt: 7, maxPt: 13, lineHeight: 1.4 },
};

export function fontDir(): string {
  return path.join(process.cwd(), "assets", "fonts");
}

export function fontFiles(): string[] {
  const dir = fontDir();
  return Object.values(FILES).map((f) => path.join(dir, f));
}

const metricsCache = new Map<Family, FontMetrics>();

export function metrics(family: Family): FontMetrics {
  let m = metricsCache.get(family);
  if (!m) {
    m = parseFont(fs.readFileSync(path.join(fontDir(), FILES[family])));
    metricsCache.set(family, m);
  }
  return m;
}
