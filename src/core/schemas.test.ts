import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PHOTO_FITS, printPixelSize } from "./constants";
import { CardSchema, PhotoFrontSchema } from "./schemas";

type Described = { properties: Record<string, { description?: string }> };
const described = () => (z.toJSONSchema(PhotoFrontSchema, { io: "input" }) as unknown as Described).properties;

describe("photo fronts", () => {
  it("default to a plain photo that fills the card, with no frame and no caption", () => {
    const front = PhotoFrontSchema.parse({ type: "photo", uploadId: "up_fixture" });
    expect(front).toEqual({ type: "photo", uploadId: "up_fixture", fit: "cover" });
    expect(CardSchema.parse({ front: { type: "photo", uploadId: "up_fixture" }, message: "Hi" }).front)
      .toEqual({ type: "photo", uploadId: "up_fixture", fit: "cover" });
  });

  it("keep a frame and a caption only when asked for", () => {
    expect(PhotoFrontSchema.parse({ type: "photo", uploadId: "up_fixture", fit: "frame", frameDesignId: "frame-lights", greetingLang: "de" }))
      .toEqual({ type: "photo", uploadId: "up_fixture", fit: "frame", frameDesignId: "frame-lights", greetingLang: "de" });
  });

  it("tell agents what each fit does, that captions are opt-in, and the ideal image size", () => {
    const { fit, frameDesignId, greetingLang } = described();
    for (const name of PHOTO_FITS) expect(fit.description).toContain(`"${name}"`);
    expect(fit.description).toContain('"cover" (default)');
    const { width, height } = printPixelSize("a6", "landscape");
    expect(fit.description).toContain(`${width} × ${height} px`);
    expect(fit.description).toContain(`${height} × ${width} px`);
    expect(frameDesignId.description).toContain('fit="frame"');
    expect(greetingLang.description).toMatch(/no caption/i);
    expect(greetingLang.description).toContain('"cover"');
  });
});
