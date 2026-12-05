/**
 * The ideal photo for a photo front, for people and agents. It is the full-bleed A6 print canvas at
 * 300 dpi: fit "cover" uses a photo of exactly this size 1:1, and only the bleed is trimmed off.
 */
import { PRINT_PROFILES, PRINT_SPECS, frontProfileOf, printPixelSize, profilePixelSize, type Orientation, type PrintProfile } from "./constants";

export const IDEAL_PHOTO_PX = printPixelSize("a6", "landscape");

/** Print tolerance to keep clear inside the trimmed edge, like the designs' safe area. */
const PRINT_TOLERANCE_MM = 4;

/**
 * How far in from every edge of an ideal-size photo to keep text and faces, in its pixels: the deepest any
 * card front cuts (the bleed, plus the centre crop to the US 4 × 6 in shape) and the print tolerance,
 * rounded up to 10 px. Portrait cuts mirror landscape ones, so landscape covers both.
 */
export const PHOTO_SAFE_MARGIN_PX = (() => {
  const ideal = IDEAL_PHOTO_PX;
  let cut = 0;
  for (const profile of Object.keys(PRINT_PROFILES) as PrintProfile[]) {
    if (frontProfileOf(profile) !== profile) continue;
    const { bleedMm, dpi } = PRINT_PROFILES[profile];
    const card = profilePixelSize(profile, "landscape");
    const scale = Math.max(card.width / ideal.width, card.height / ideal.height);
    const bleed = ((bleedMm / 25.4) * dpi) / scale;
    const cropX = (ideal.width * scale - card.width) / 2 / scale;
    const cropY = (ideal.height * scale - card.height) / 2 / scale;
    cut = Math.max(cut, cropX + bleed, cropY + bleed);
  }
  return Math.ceil((cut + (PRINT_TOLERANCE_MM / 25.4) * PRINT_SPECS.a6.dpi) / 10) * 10;
})();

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
