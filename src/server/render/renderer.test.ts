import { describe, expect, it } from "vitest";
import sharp, { type Region } from "sharp";
import { PRINT_SPECS, printPixelSize, type Format, type Orientation } from "@/core/constants";
import { PhotoFrontSchema } from "@/core/schemas";
import type { RenderSpec } from "@/server/contracts";
import { AppError } from "@/server/contracts";
import { designs } from "@/designs/registry";
import { renderer } from "./index";
import { BACK_MARGINS, BACK_STYLE, backContent, backGeometry, layoutMessage } from "./layout";
import { textWidth } from "./text";

const FORMATS: Array<[Format, Orientation]> = [
  ["a6", "landscape"],
  ["a6", "portrait"],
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

const RLO = String.fromCodePoint(0x202e);
const PDF = String.fromCodePoint(0x202c);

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

  it("keeps a detailed Lob photo within its 5 MB artwork limit", async () => {
    const width = 1875;
    const height = 1275;
    const pixels = Buffer.alloc(width * height * 3);
    let seed = 127;
    for (let i = 0; i < pixels.length; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223;
      pixels[i] = seed >>> 24;
    }
    const image = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
      .toBuffer();
    const png = await renderer.renderFront(base({
      printProfile: "lob_4x6",
      front: { type: "photo", fit: "cover", image },
    }));
    expect(png.byteLength).toBeLessThanOrEqual(5_000_000);
    expect(await sharp(png).metadata()).toMatchObject({ format: "png", width, height, density: 300 });
  });

  it("renders a visibly different localized greeting on Atomic Pine", async () => {
    const english = await renderer.renderFront(base({
      purpose: "preview",
      front: { type: "design", designId: "atomic-pine", greetingLang: "en" },
    }));
    const german = await renderer.renderFront(base({
      purpose: "preview",
      front: { type: "design", designId: "atomic-pine", greetingLang: "de" },
    }));
    expect(english.equals(german)).toBe(false);
  });

  it.each([
    [{ type: "design", designId: "untrusted-design-fixture" }, "card.front.designId", "Unknown design id."],
    [{ type: "photo", fit: "frame", frameDesignId: "untrusted-frame-fixture", image: Buffer.alloc(0) }, "card.front.frameDesignId", "Unknown frame id."],
  ] as const)("identifies the design field and omits the supplied value", async (front, field, message) => {
    await expect(renderer.renderFront(base({ front }))).rejects.toMatchObject({
      code: "unknown_design", message, opts: { field, hint: expect.stringContaining("list_designs") },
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

describe("plain photo template (the default photo front)", () => {
  const blue = [58, 110, 165];
  const solid = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: { r: blue[0], g: blue[1], b: blue[2] } } }).jpeg({ quality: 100 }).toBuffer();
  const plainFront = async (over: Record<string, unknown> = {}): Promise<RenderSpec["front"]> => {
    const { uploadId: _id, ...front } = PhotoFrontSchema.parse({ type: "photo", uploadId: "up_fixture", ...over });
    void _id;
    return { ...front, image: await solid(1600, 1200) };
  };
  // stats() reads the input image, so drop the preview's alpha channel by hand.
  const channelRange = async (png: Buffer) => (await sharp(png).stats()).channels.slice(0, 3).map(({ min, max }) => [min, max]);

  it.each([["print"], ["preview"]] as const)("covers the whole %s with the photo: no frame, caption or banner", async (purpose) => {
    for (const [, orientation] of FORMATS) {
      const png = await renderer.renderFront(base({ purpose, orientation, front: await plainFront() }));
      const ranges = await channelRange(png);
      ranges.forEach(([min, max], channel) => {
        expect(min, `${orientation} channel ${channel} min`).toBeGreaterThanOrEqual(blue[channel] - 4);
        expect(max, `${orientation} channel ${channel} max`).toBeLessThanOrEqual(blue[channel] + 4);
      });
    }
  });

  it("adds the greeting caption on a dark band only when greetingLang is set", async () => {
    const png = await renderer.renderFront(base({ purpose: "preview", front: await plainFront({ greetingLang: "en" }) }));
    const { width, height } = await sharp(png).metadata();
    const band = await sharp(png).extract({ left: 0, top: Math.round(height * 0.8), width, height: height - Math.round(height * 0.8) }).png().toBuffer();
    const [r, g, b] = await channelRange(band);
    expect(Math.min(r[0], g[0], b[0])).toBeLessThan(blue[0] - 10); // darkened band
    expect(Math.min(r[1], g[1], b[1])).toBeGreaterThan(235); // white caption text
  });
});

describe("preview honesty", () => {
  const meanDifference = async (a: Buffer, b: Buffer) => {
    const [x, y] = await Promise.all([a, b].map((png) => sharp(png).removeAlpha().raw().toBuffer()));
    let total = 0;
    for (let i = 0; i < x.length; i++) total += Math.abs(x[i] - y[i]);
    return total / x.length;
  };

  it.each(FORMATS)("the %s %s cover preview is the print file's trim box, crop included", async (format, orientation) => {
    const front: RenderSpec["front"] = { type: "photo", fit: "cover", image: await photo(2400, 1000) };
    const [print, preview] = await Promise.all([
      renderer.renderFront(base({ format, orientation, front })),
      renderer.renderFront(base({ format, orientation, front, purpose: "preview" })),
    ]);
    const full = await sharp(print).metadata();
    const shown = await sharp(preview).metadata();
    const bleed = Math.round((PRINT_SPECS[format].bleedMm / 25.4) * PRINT_SPECS[format].dpi);
    const trim = { left: bleed, top: bleed, width: full.width - 2 * bleed, height: full.height - 2 * bleed };
    const scaled = (region: Region) => sharp(print).extract(region).resize(shown.width, shown.height, { fit: "fill" }).png().toBuffer();
    const honest = await meanDifference(await scaled(trim), preview);
    const untrimmed = await meanDifference(await scaled({ left: 0, top: 0, width: full.width, height: full.height }), preview);
    expect(honest).toBeLessThan(1.5);
    expect(untrimmed).toBeGreaterThan(honest * 2);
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
      message: `Hi ${RLO}evil${PDF} 👨‍👩‍👧 and 👨‍👩‍👧 ❤️`,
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

  it("detects a message that fits print.one but does not fit Lob before printing", async () => {
    const spec = base({ message: "W".repeat(400), font: "handwritten", printProfile: "lob_4x6" });
    expect(renderer.measureMessage({ ...spec, printProfile: undefined }).fits).toBe(true);
    expect(renderer.measureMessage(spec).fits).toBe(false);
    await expect(renderer.renderBack(spec)).rejects.toMatchObject({ code: "message_too_long" });
  });

  it("measures German print.one recipients at the narrower Deutsche Post geometry", async () => {
    const spec = base({ message: "W".repeat(350), font: "handwritten", printProfile: "printone_a6_de" });
    expect(renderer.measureMessage({ ...spec, printProfile: "printone_a6" }).fits).toBe(true);
    expect(renderer.measureMessage(spec).fits).toBe(false);
    await expect(renderer.renderBack(spec)).rejects.toMatchObject({ code: "message_too_long" });
  });

  it("shrinks the font to fit a long message on German cards before rejecting it", () => {
    const words = "Dear friends, thank you for a wonderful year full of long walks, good food and laughter. ";
    const message = words.repeat(10).slice(0, 500);
    for (const font of ["handwritten", "script", "serif", "print"] as const) {
      const r = renderer.measureMessage({ message, from: "With love from all of us at number 12", font, format: "a6", orientation: "landscape", printProfile: "printone_a6_de" });
      expect(r.fits, font).toBe(true);
    }
  });

  it("is deterministic", () => {
    const input = { message: "Joyeux Noël à toute la famille", font: "script" as const, format: "a6" as const, orientation: "landscape" as const };
    expect(renderer.measureMessage(input)).toEqual(renderer.measureMessage(input));
  });
});

// Dancing Script and Fraunces have no Cyrillic or Greek, so their letters used to be dropped from the card.
describe("message font fallbacks", () => {
  const box = backGeometry("printone_a6").message;
  const UK = "Дорогі мамо й тато! Щасливого Різдва та веселих свят. Ґанок, їжак, єнот.";
  const RU = "Дорогая бабушка! С Рождеством и Новым годом!";
  const EL = "Καλά Χριστούγεννα και ευτυχισμένο το νέο έτος! Με αγάπη.";

  it.each([
    ["script", "Frohe Weihnachten und ein gutes neues Jahr", "Dancing Script"],
    ["script", UK, "Marck Script"],
    ["script", RU, "Marck Script"],
    ["script", EL, "Mansalva"],
    ["serif", UK, "Literata"],
    ["serif", EL, "Literata"],
    ["handwritten", UK, "Caveat Medium"],
    ["handwritten", EL, "Mansalva"],
    ["print", UK, "Inter Regular"],
    ["print", EL, "Inter Regular"],
  ] as const)("prints %s text %# in %s", (font, message, family) => {
    const l = layoutMessage({ message, font }, box);
    expect(l.unsupported).toEqual([]);
    expect(l.face.family).toBe(family);
  });

  it("sets the sign-off in the same face as the message", () => {
    const l = layoutMessage({ message: "Merry Christmas and a happy new year!", from: "Роман", font: "script" }, box);
    expect(l.unsupported).toEqual([]);
    expect(l.face.family).toBe("Marck Script");
  });

  it("moves on to a face that also has the Latin letters a Cyrillic message uses", () => {
    // Marck Script has every Polish, Czech and Nordic letter but not the Romanian ț.
    const l = layoutMessage({ message: "З Різдвом! Crăciun fericit și mulțumesc!", font: "script" }, box);
    expect(l.unsupported).toEqual([]);
    expect(l.face.family).toBe("Caveat Medium");
  });

  it("keeps the chosen font when no face prints a character", () => {
    const l = layoutMessage({ message: "Frohe Weihnachten 🎄", font: "script" }, box);
    expect(l.face.family).toBe("Dancing Script");
    expect(l.unsupported).toEqual(["🎄"]);
  });

  it("does not change typeface for a symbol that only a later face has", () => {
    // Literata has a heart; Fraunces does not.
    const l = layoutMessage({ message: "Merry Christmas ❤", font: "serif" }, box);
    expect(l.face.family).toBe("Fraunces Text");
    expect(l.unsupported).toEqual(["❤"]);
  });

  it("fits 600 Cyrillic or Greek characters in every font", () => {
    for (const text of [UK, EL]) {
      const message = `${text} `.repeat(20).slice(0, 600);
      for (const font of ["handwritten", "script", "serif", "print"] as const) {
        const r = renderer.measureMessage({ message, from: "Роман і Олена", font, format: "a6", orientation: "landscape" });
        expect(r.fits, font).toBe(true);
        expect(r.unsupportedChars, font).toEqual([]);
      }
    }
  });

  it("closes Marck Script's wide word gaps and measures the tighter spacing", () => {
    const l = layoutMessage({ message: UK, font: "script" }, box);
    expect(l.face.wordSpacing).toBeLessThan(0);
    const svg = backContent({ geometry: backGeometry("printone_a6"), layout: l, accent: "#1f5c4a", purpose: "print" });
    expect(svg).toContain(`font-family="Marck Script"`);
    expect(svg).toMatch(/word-spacing="-[\d.]+"/);
    expect(textWidth("Marck Script", "мамо й тато", 10, 0, l.face.wordSpacing! * 10)).toBeLessThan(textWidth("Marck Script", "мамо й тато", 10));
  });

  it("renders Cyrillic backs in every font at print size", async () => {
    for (const font of ["handwritten", "script", "serif", "print"] as const) {
      const png = await renderer.renderBack(base({ font, message: UK, from: "Роман" }));
      const meta = await sharp(png).metadata();
      expect({ width: meta.width, height: meta.height }).toEqual(printPixelSize("a6", "landscape"));
    }
  });
});

describe("renderBack", () => {
  it("prints only the website in the footer", () => {
    expect(BACK_STYLE.footerText).toBe("sendchristmaspostcard.com");
  });

  it("shows a recipient on a trimmed preview and omits the recipient from print", async () => {
    const print = await renderer.renderBack(base());
    expect((await renderer.renderBack(base({ recipient }))).equals(print)).toBe(true);

    const spec = base({ purpose: "preview" });
    const blank = await renderer.renderBack(spec);
    const addressed = await renderer.renderBack({ ...spec, recipient });
    const meta = await sharp(addressed).metadata();
    expect(meta.width).toBe(1200);
    expect(addressed.equals(blank)).toBe(false);
  });

  // Clear-zone edges are measured from the provider guides, in full-bleed pixels at 300 dpi.
  const profiles = [
    { printProfile: "printone_a6", format: "a6", width: 1819, height: 1311, right: 1053, bottom: 1041, bottomLeft: 131 },
    { printProfile: "printone_a6_de", format: "a6", width: 1819, height: 1311, right: 765, bottom: 1041, bottomLeft: 131 },
    { printProfile: "lob_4x6", format: "a6", width: 1875, height: 1275, right: 807 },
    { printProfile: "stannp_a6", format: "a6", width: 1819, height: 1311, right: 907 },
  ] as const;

  it.each(profiles)("prints $printProfile at its own geometry with white postal areas", async (profile) => {
    const { printProfile, format, width, height, right } = profile;
    const message = "Dear friends, thank you for a wonderful year full of long walks, good food and laughter. ".repeat(7).slice(0, 600);
    const spec = base({ printProfile, format, orientation: "portrait", font: "print", message, recipient });
    const front = await sharp(await renderer.renderFront(spec)).metadata();
    expect(front).toMatchObject({ width: height, height: width, density: 300 });

    const back = sharp(await renderer.renderBack(spec));
    expect(await back.metadata()).toMatchObject({ width, height, density: 300 });
    const rightStats = await sharp(await back.clone().extract({ left: right, top: 0, width: width - right, height }).png().toBuffer()).stats();
    expect(rightStats.channels.every(({ min }) => min === 255)).toBe(true);
    if ("bottom" in profile) {
      const strip = await back.clone().extract({ left: profile.bottomLeft, top: profile.bottom, width: width - profile.bottomLeft, height: height - profile.bottom }).png().toBuffer();
      expect((await sharp(strip).stats()).channels.every(({ min }) => min === 255)).toBe(true);
    }
  });

  it("keeps the standard A6 preview geometry when a print profile is supplied", async () => {
    const spec = base({ purpose: "preview", recipient });
    expect((await renderer.renderFront({ ...spec, printProfile: "lob_4x6" })).equals(await renderer.renderFront(spec))).toBe(true);
    expect((await renderer.renderBack({ ...spec, printProfile: "lob_4x6" })).equals(await renderer.renderBack(spec))).toBe(true);
  });

  it("keeps every mark at least 3 mm clear of print.one's Deutsche Post address box", () => {
    // Box measured from print.one's DE preview: x >= 64.8 mm on the full-bleed canvas.
    const g = backGeometry("printone_a6_de");
    expect(g.message.x + g.message.w).toBeLessThanOrEqual(64.8 - 6 + 1e-9);
    expect(g.zoneX - BACK_MARGINS.gutter / 2).toBeLessThanOrEqual(64.8 - 3 + 1e-9);
    expect(backGeometry("printone_a6").message.w).toBeGreaterThan(g.message.w);
  });

  it("shares the front and shows the German column on the preview back", async () => {
    const print = base({ message: "Frohe Weihnachten!", recipient: { ...recipient, country: "DE" } });
    expect((await renderer.renderFront({ ...print, printProfile: "printone_a6_de" })).equals(await renderer.renderFront(print))).toBe(true);
    const preview = { ...print, purpose: "preview" as const };
    const de = await renderer.renderBack({ ...preview, printProfile: "printone_a6_de" });
    expect(await sharp(de).metadata()).toMatchObject({ width: 1200 });
    expect(de.equals(await renderer.renderBack(preview))).toBe(false);
    expect((await renderer.renderFront({ ...preview, printProfile: "printone_a6_de" })).equals(await renderer.renderFront(preview))).toBe(true);
  });

  it("backs are always landscape, even for portrait fronts", async () => {
    const png = await renderer.renderBack(base({ orientation: "portrait" }));
    const meta = await sharp(png).metadata();
    expect({ width: meta.width, height: meta.height }).toEqual(printPixelSize("a6", "landscape"));
  });

  it("renders every font and format at print size", async () => {
    for (const font of ["handwritten", "script", "serif", "print"] as const) {
      for (const [format, orientation] of FORMATS) {
        const png = await renderer.renderBack(base({ font, format, orientation, message: "Glædelig jul og godt nytår! Šťastné a veselé." }));
        const meta = await sharp(png).metadata();
        expect({ width: meta.width, height: meta.height }).toEqual(printPixelSize(format, "landscape"));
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
