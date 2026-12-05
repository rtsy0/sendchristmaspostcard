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
  marck: "Marck Script",
  mansalva: "Mansalva",
  literata: "Literata",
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
  "Marck Script": "MarckScript-Regular.ttf",
  Mansalva: "Mansalva-Regular.ttf",
  Literata: "Literata-Regular.ttf",
};

/** A typeface for the message on the back. Sizes in points; line height as a multiple of the size; word spacing in em. */
export interface MessageFace {
  family: Family;
  minPt: number;
  maxPt: number;
  lineHeight: number;
  /** Added to every space. Marck Script's spaces are twice as wide as Dancing Script's. */
  wordSpacing?: number;
}

const CAVEAT: MessageFace = { family: FAMILY.caveat, minPt: 10, maxPt: 20, lineHeight: 1.12 };
const DANCING: MessageFace = { family: FAMILY.dancing, minPt: 9, maxPt: 17, lineHeight: 1.22 };
const FRAUNCES: MessageFace = { family: FAMILY.frauncesText, minPt: 7.5, maxPt: 14, lineHeight: 1.36 };
const INTER: MessageFace = { family: FAMILY.inter, minPt: 7, maxPt: 13, lineHeight: 1.4 };
// Look-alikes for the scripts the first faces lack: Marck Script (Cyrillic) for Dancing Script,
// Literata (Cyrillic, Greek) for Fraunces, Mansalva (Greek) for Caveat. Inter has Latin, Cyrillic and Greek.
const MARCK: MessageFace = { family: FAMILY.marck, minPt: 9, maxPt: 17, lineHeight: 1.22, wordSpacing: -0.22 };
const LITERATA: MessageFace = { family: FAMILY.literata, minPt: 7.5, maxPt: 14, lineHeight: 1.36 };
const MANSALVA: MessageFace = { family: FAMILY.mansalva, minPt: 8, maxPt: 15, lineHeight: 1.2 };

/**
 * Message fonts on the back, each a list of faces. A message (with its sign-off) is set in the first face
 * that has every character, so one card never mixes two typefaces; see pickFace in ./layout.
 */
export const MESSAGE_FONTS: Record<FontId, readonly [MessageFace, ...MessageFace[]]> = {
  handwritten: [CAVEAT, MANSALVA, INTER],
  script: [DANCING, MARCK, CAVEAT, MANSALVA, INTER],
  serif: [FRAUNCES, LITERATA, INTER],
  print: [INTER],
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
