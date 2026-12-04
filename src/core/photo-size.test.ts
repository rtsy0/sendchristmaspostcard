import { describe, expect, it } from "vitest";
import { PRINT_SPECS, printPixelSize } from "./constants";
import { IDEAL_PHOTO_PX, PHOTO_SIZE_GUIDANCE, PHOTO_SIZE_HINT, orientationFor } from "./photo-size";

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
