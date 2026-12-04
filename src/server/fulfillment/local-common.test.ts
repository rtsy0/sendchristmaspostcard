import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError } from "@/server/contracts";
import { encodeMultipart, prepareArtwork, providerError } from "./local-common";

async function png(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#c00" } }).png().toBuffer();
}

describe("encodeMultipart", () => {
  it("is deterministic for the same seed and parses as form data", async () => {
    const fields = [
      { name: "to[name]", value: "Ada Lovelace" },
      { name: "front", value: Buffer.from("PNGDATA"), filename: "front.png", contentType: "image/png" },
    ];
    const a = encodeMultipart(fields, "seed-1");
    const b = encodeMultipart(fields, "seed-1");
    expect(a.contentType).toBe(b.contentType);
    expect(Buffer.compare(a.body, b.body)).toBe(0);
    expect(encodeMultipart(fields, "seed-2").contentType).not.toBe(a.contentType);

    const form = await new Response(new Uint8Array(a.body), { headers: { "content-type": a.contentType } }).formData();
    expect(form.get("to[name]")).toBe("Ada Lovelace");
    const file = form.get("front") as File;
    expect(file.name).toBe("front.png");
    expect(file.type).toBe("image/png");
    expect(Buffer.from(await file.arrayBuffer()).toString()).toBe("PNGDATA");
  });

  it("keeps UTF-8 text intact", async () => {
    const { body, contentType } = encodeMultipart([{ name: "n", value: "Zoë Żółć" }], "s");
    const form = await new Response(new Uint8Array(body), { headers: { "content-type": contentType } }).formData();
    expect(form.get("n")).toBe("Zoë Żółć");
  });
});

describe("prepareArtwork", () => {
  it("passes a landscape PNG at the profile size through unchanged", async () => {
    const front = await png(1875, 1275);
    expect(await prepareArtwork(front, "lob_4x6", "front")).toBe(front);
  });

  it("rotates a portrait front into the landscape print size", async () => {
    const out = await prepareArtwork(await png(1275, 1875), "lob_4x6", "front");
    const meta = await sharp(out).metadata();
    expect([meta.width, meta.height]).toEqual([1875, 1275]);
  });

  it("rejects a portrait back (the address zone is fixed on a landscape back)", async () => {
    await expect(prepareArtwork(await png(1311, 1819), "stannp_a6", "back")).rejects.toMatchObject({ code: "fulfilment_error" });
  });

  it("rejects artwork at the wrong geometry", async () => {
    const err = await prepareArtwork(await png(1819, 1311), "lob_4x6", "front").catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("fulfilment_error");
  });
});

describe("providerError", () => {
  it("marks 429 and 5xx as retryable", () => {
    expect(providerError("lob", 429, "x").opts.retryable).toBe(true);
    expect(providerError("lob", 503, "x").opts.retryable).toBe(true);
    expect(providerError("lob", 400, "x").opts.retryable).toBe(false);
  });
});
