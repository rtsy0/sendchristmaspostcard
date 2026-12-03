import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { printPixelSize, type Format, type Orientation } from "@/core/constants";
import type { RenderSpec } from "@/server/contracts";
import { AppError } from "@/server/contracts";
import { designs } from "@/designs/registry";
import { renderer } from "./index";

const FORMATS: Array<[Format, Orientation]> = [
  ["a6", "landscape"],
  ["a6", "portrait"],
  ["square", "landscape"],
];

const recipient = {
  name: "Zuzanna Wójcik-Brzęczyszczykiewicz",
  line1: "ul. Długa 12/4",
  postalCode: "00-238",
  city: "Warszawa",
  country: "PL",
};

function base(over: Partial<RenderSpec> = {}): RenderSpec {
  return {
    format: "a6",
    orientation: "landscape",
    front: { type: "design", designId: designs[0].id, greetingLang: "en" },
    message: "Dear Anna, wishing you a warm and peaceful Christmas. See you in spring!",
    from: "Love, Tom",
    font: "handwritten",
    purpose: "print",
    ...over,
  };
}

/** A synthetic photo: a colourful gradient with a dark bar, never pure white. */
async function photo(width: number, height: number): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#3a6ea5"/><stop offset="1" stop-color="#e0a030"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/><rect x="0" y="${height * 0.4}" width="${width}" height="${height * 0.2}" fill="#202830"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

async function cornerPixels(png: Buffer): Promise<number[][]> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => {
    const i = (y * info.width + x) * 3;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const m = 2;
  return [at(m, m), at(info.width - 1 - m, m), at(m, info.height - 1 - m), at(info.width - 1 - m, info.height - 1 - m)];
}

const isWhite = (p: number[]) => p.every((c) => c >= 250);

describe("registry", () => {
  it("has 12 designs and 3 photo frames with unique ids", () => {
    expect(designs.filter((d) => d.kind === "design")).toHaveLength(12);
    expect(designs.filter((d) => d.kind === "frame")).toHaveLength(3);
    expect(new Set(designs.map((d) => d.id)).size).toBe(designs.length);
  });
});

describe("renderFront at print size", () => {
  for (const d of designs) {
    it(`${d.id} renders at printPixelSize in all formats`, async () => {
      const img = await photo(1200, 900);
      for (const [format, orientation] of FORMATS) {
        const front: RenderSpec["front"] =
          d.kind === "frame"
            ? { type: "photo", image: img, fit: "frame", frameDesignId: d.id, greetingLang: "de" }
            : { type: "design", designId: d.id, greetingLang: "de" };
        const png = await renderer.renderFront(base({ format, orientation, front }));
        const meta = await sharp(png).metadata();
        const want = printPixelSize(format, orientation);
        expect({ w: meta.width, h: meta.height, f: meta.format }).toEqual({ w: want.width, h: want.height, f: "png" });
      }
    });
  }

  it("throws unknown_design for an unknown id", async () => {
    await expect(renderer.renderFront(base({ front: { type: "design", designId: "nope" } }))).rejects.toMatchObject({
      code: "unknown_design",
    });
  });
});

describe("photo fits", () => {
  const shapes: Array<[string, number, number]> = [
    ["panorama 4000x600", 4000, 600],
    ["phone 9:16", 900, 1600],
  ];
  for (const [label, w, h] of shapes) {
    for (const fit of ["frame", "cover", "full"] as const) {
      for (const [format, orientation] of FORMATS) {
        it(`${label} fit=${fit} ${format}/${orientation} has no white bars`, async () => {
          const png = await renderer.renderFront(
            base({ format, orientation, front: { type: "photo", image: await photo(w, h), fit } }),
          );
          const meta = await sharp(png).metadata();
          expect(meta.width).toBe(printPixelSize(format, orientation).width);
          for (const p of await cornerPixels(png)) expect(isWhite(p)).toBe(false);
        });
      }
    }
  }

  it("cover keeps the photo undistorted (the centre bar stays horizontal)", async () => {
    // 4:3 photo with a dark horizontal band in the middle 20%; on a landscape card cover-crop keeps it centred.
    const png = await renderer.renderFront(base({ front: { type: "photo", image: await photo(1600, 1200), fit: "cover" } }));
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const row = Math.round(info.height / 2);
    const i = (row * info.width + Math.round(info.width / 2)) * 3;
    expect(data[i]).toBeLessThan(60);
  });
});

describe("measureMessage", () => {
  it("rejects 600 W with no spaces", () => {
    const r = renderer.measureMessage({ message: "W".repeat(600), font: "handwritten", format: "a6", orientation: "landscape" });
    expect(r.fits).toBe(false);
    expect(r.lines).toBeGreaterThan(r.maxLines);
  });

  it("accepts Polish/Czech/Danish diacritics and reports emoji", () => {
    const r = renderer.measureMessage({
      message: "Wesołych Świąt! Veselé Vánoce, Glædelig jul 🎄",
      font: "handwritten",
      format: "a6",
      orientation: "landscape",
    });
    expect(r.fits).toBe(true);
    expect(r.unsupportedChars).toEqual(["🎄"]);
  });

  it("strips bidi controls silently and reports compound emoji once", () => {
    const r = renderer.measureMessage({
      message: "Hi ‮evil‬ 👨‍👩‍👧 and 👨‍👩‍👧 ❤️",
      font: "serif",
      format: "a6",
      orientation: "portrait",
    });
    expect(r.fits).toBe(true);
    expect(r.unsupportedChars).toEqual(["👨‍👩‍👧", "❤️"]);
  });

  it("fits a typical 600-char message in every font and format", () => {
    const words = "Dear friends, thank you for a wonderful year full of long walks, good food and laughter. ";
    const message = words.repeat(10).slice(0, 600);
    for (const font of ["handwritten", "script", "serif", "print"] as const) {
      for (const [format, orientation] of FORMATS) {
        const r = renderer.measureMessage({ message, from: "With love from all of us at number 12", font, format, orientation });
        expect(r.fits, `${font} ${format} ${orientation}`).toBe(true);
      }
    }
  });

  it("is deterministic", () => {
    const input = { message: "Joyeux Noël à toute la famille", font: "script" as const, format: "a6" as const, orientation: "landscape" as const };
    expect(renderer.measureMessage(input)).toEqual(renderer.measureMessage(input));
  });
});

describe("renderBack", () => {
  async function rightHalf(png: Buffer, width: number, height: number) {
    const img = await sharp(png).resize(width, height, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const out: number[] = [];
    for (let y = 0; y < height; y++) for (let x = Math.ceil(width * 0.55); x < width; x++) out.push(img[(y * width + x) * 3]);
    return out;
  }

  it("print back leaves the address zone empty; preview shows the address", async () => {
    const spec = base({ recipient });
    const print = await renderer.renderBack({ ...spec, purpose: "print" });
    const preview = await renderer.renderBack({ ...spec, purpose: "preview" });
    const pm = await sharp(print).metadata();
    expect({ w: pm.width, h: pm.height }).toEqual(printPixelSize("a6", "landscape"));
    const vm = await sharp(preview).metadata();
    expect(Math.max(vm.width!, vm.height!)).toBeGreaterThanOrEqual(1100);
    expect(Math.max(vm.width!, vm.height!)).toBeLessThanOrEqual(1300);

    const p = await rightHalf(print, 400, 284);
    const v = await rightHalf(preview, 400, 284);
    expect(Math.min(...p)).toBeGreaterThan(240); // nothing drawn on the print right half
    expect(Math.min(...v)).toBeLessThan(120); // the preview shows ink (address, stamp)
  });

  it("renders every font and format at print size", async () => {
    for (const font of ["handwritten", "script", "serif", "print"] as const) {
      for (const [format, orientation] of FORMATS) {
        const png = await renderer.renderBack(base({ font, format, orientation, message: "Glædelig jul og godt nytår! Šťastné a veselé." }));
        const meta = await sharp(png).metadata();
        expect({ w: meta.width, h: meta.height }).toEqual(printPixelSize(format, orientation));
      }
    }
  });

  it("throws message_too_long when the message cannot fit", async () => {
    await expect(renderer.renderBack(base({ message: "W".repeat(600) }))).rejects.toBeInstanceOf(AppError);
  });

  it("adds a TEST watermark on previews", async () => {
    const spec = base({ purpose: "preview" });
    const plain = await renderer.renderFront(spec);
    const marked = await renderer.renderFront({ ...spec, watermark: "TEST" });
    expect(Buffer.compare(plain, marked)).not.toBe(0);
  });
});

describe("designSummaries", () => {
  it("returns absolute thumbnail URLs", async () => {
    const { designSummaries } = await import("@/designs/registry");
    const s = designSummaries("https://example.test");
    expect(s).toHaveLength(15);
    expect(s[0].thumbnailUrl).toBe(`https://example.test/designs/${s[0].id}.png`);
  });
});
