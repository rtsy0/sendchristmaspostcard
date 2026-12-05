import { describe, expect, it } from "vitest";
import { PRINT_PROFILES, PRINT_SPECS, printPixelSize, profilePixelSize } from "./constants";
import { IDEAL_PHOTO_PX, PHOTO_SAFE_MARGIN_PX, PHOTO_SIZE_GUIDANCE, PHOTO_SIZE_HINT, orientationFor } from "./photo-size";

const sentences = (text: string) => text.split(/(?<=\.)\s+/).filter(Boolean);

describe("photo size guidance", () => {
  it("is the full-bleed A6 print canvas at 300 dpi", () => {
    expect(IDEAL_PHOTO_PX).toEqual(printPixelSize("a6", "landscape"));
    expect(IDEAL_PHOTO_PX).toEqual({ width: 1819, height: 1311 });
    expect(PRINT_SPECS.a6).toMatchObject({ trimMm: [148, 105], bleedMm: 3, dpi: 300 });
  });

  it.each([["agents", PHOTO_SIZE_GUIDANCE], ["people", PHOTO_SIZE_HINT]])("gives %s both orientations in at most two sentences", (_who, text) => {
    expect(text).toContain("1819 × 1311 px");
    expect(text).toContain("1311 × 1819 px");
    expect(text).toMatch(/centre-cropped/);
    expect(sentences(text).length).toBeLessThanOrEqual(2);
  });

  it.each([
    [{ width: 4032, height: 3024 }, "landscape"],
    [{ width: 1080, height: 1920 }, "portrait"],
    [{ width: 1500, height: 1500 }, undefined],
  ] as const)("picks the card orientation that crops %o least", (size, orientation) => {
    expect(orientationFor(size)).toBe(orientation);
  });

  it("names the fit that keeps the whole photo", () => {
    expect(PHOTO_SIZE_GUIDANCE).toContain('fit "full"');
    expect(PHOTO_SIZE_GUIDANCE).toContain("35 px");
    expect(PHOTO_SIZE_HINT).toContain("Fit entire photo");
  });
});

describe("photo safe margin", () => {
  // A 1819 × 1311 image on a US card is scaled to 1875 px wide and loses 37 px top and bottom to the
  // 4 × 6 in shape, then another 36 px of bleed: the most any card cuts from an ideal-size photo.
  it("clears the deepest cut of any card, plus a 4 mm print tolerance, rounded up to 10 px", () => {
    const lob = profilePixelSize("lob_4x6", "landscape");
    const scale = Math.max(lob.width / IDEAL_PHOTO_PX.width, lob.height / IDEAL_PHOTO_PX.height);
    const bleed = ((PRINT_PROFILES.lob_4x6.bleedMm / 25.4) * 300) / scale;
    const cut = (IDEAL_PHOTO_PX.height * scale - lob.height) / 2 / scale + bleed;
    expect(cut).toBeCloseTo(73.4, 1);
    expect(PHOTO_SAFE_MARGIN_PX).toBe(Math.ceil((cut + (4 / 25.4) * 300) / 10) * 10);
    expect(PHOTO_SAFE_MARGIN_PX).toBe(130);
  });
});
