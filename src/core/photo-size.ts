/**
 * The ideal photo for a photo front, for people and agents. It is the full-bleed A6 print canvas at
 * 300 dpi: fit "cover" uses a photo of exactly this size 1:1, and only the bleed is trimmed off.
 */
import { PRINT_SPECS, printPixelSize, type Orientation } from "./constants";

export const IDEAL_PHOTO_PX = printPixelSize("a6", "landscape");

const { width, height } = IDEAL_PHOTO_PX;
const landscape = `${width} × ${height} px`;
const portrait = `${height} × ${width} px`;
const bleedPx = Math.round((PRINT_SPECS.a6.bleedMm / 25.4) * PRINT_SPECS.a6.dpi);

/** Upload tool and endpoint descriptions, /agents, llms.txt and SKILL.md. */
export const PHOTO_SIZE_GUIDANCE = `Ideal photo size: ${landscape} for landscape or ${portrait} for portrait (A6 at 300 dpi, including a ${bleedPx} px edge that is trimmed off). Other shapes are centre-cropped to fill the card; use fit "full" or a frame to keep the whole photo.`;

/** The card orientation that crops a photo least; undefined for a square photo, which crops the same either way. */
export function orientationFor({ width, height }: { width: number; height: number }): Orientation | undefined {
  if (width === height) return undefined;
  return width > height ? "landscape" : "portrait";
}

/** The hint under the website's upload control. */
export const PHOTO_SIZE_HINT = `Best size: ${landscape} for landscape or ${portrait} for portrait. Other shapes are centre-cropped to fill the card; choose “Fit entire photo” or a frame to keep all of it.`;
