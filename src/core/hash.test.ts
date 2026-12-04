import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalJson, canonicalPayloadHash } from "./hash";
import type { PrepareInput } from "./schemas";
import { AppError } from "@/server/contracts";

const base: PrepareInput = {
  mode: "test",
  currency: "EUR",
  card: {
    format: "a6",
    orientation: "landscape",
    font: "handwritten",
    front: { type: "design", designId: "snowy-village" },
    message: "Merry Christmas!",
  },
  recipients: [{ address: { name: "Anna", line1: "Main 1", postalCode: "1011AB", city: "Amsterdam", country: "NL" } }],
};

describe("canonicalPayloadHash", () => {
  it("is a sha256 hex string", () => {
    expect(canonicalPayloadHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("same input with keys reordered → same hash", () => {
    const reordered = {
      recipients: [{ address: { country: "NL", city: "Amsterdam", postalCode: "1011AB", line1: "Main 1", name: "Anna" } }],
      card: {
        message: "Merry Christmas!",
        front: { designId: "snowy-village", type: "design" as const },
        font: "handwritten" as const,
        orientation: "landscape" as const,
        format: "a6" as const,
      },
      currency: "EUR" as const,
      mode: "test" as const,
    };
    expect(canonicalPayloadHash(reordered)).toBe(canonicalPayloadHash(base));
  });

  it("different message → different hash", () => {
    expect(canonicalPayloadHash({ ...base, card: { ...base.card, message: "Happy holidays!" } })).not.toBe(
      canonicalPayloadHash(base),
    );
  });

  it("applies defaults before hashing", () => {
    const minimal = {
      mode: "test" as const,
      card: { front: { type: "design" as const, designId: "snowy-village" }, message: "Merry Christmas!" },
      recipients: [{ address: { name: "Anna", line1: "Main 1", postalCode: "1011AB", city: "Amsterdam", country: "nl" } }],
    };
    expect(canonicalPayloadHash(minimal)).toBe(canonicalPayloadHash(base));
  });

  it("recipient order matters", () => {
    const two = { ...base, recipients: [...base.recipients, { address: { ...base.recipients[0].address, name: "Tom" } }] };
    const swapped = { ...two, recipients: [...two.recipients].reverse() };
    expect(canonicalPayloadHash(two)).not.toBe(canonicalPayloadHash(swapped));
  });

  it("ignores a currency in the input", () => {
    for (const currency of ["PLN", "USD", "GBP", "EUR", undefined]) {
      expect(canonicalPayloadHash({ ...base, currency }), String(currency)).toBe(canonicalPayloadHash(base));
    }
  });

  it("binds the currency derived from the destinations, as earlier EUR orders did", () => {
    const sha = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex");
    expect(canonicalPayloadHash(base)).toBe(sha({ ...base, currency: "EUR" }));
    const us = { ...base, recipients: [{ address: { ...base.recipients[0].address, state: "NY", country: "US" } }] };
    expect(canonicalPayloadHash({ ...us, currency: "EUR" })).toBe(sha({ ...us, currency: "USD" }));
  });

  it("mode is bound into the hash", () => {
    expect(canonicalPayloadHash({ ...base, mode: "live" })).not.toBe(canonicalPayloadHash(base));
  });

  it("throws validation_failed for invalid input", () => {
    try {
      canonicalPayloadHash({ ...base, recipients: [] });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe("validation_failed");
    }
  });
});

describe("canonicalJson", () => {
  it("sorts keys recursively and drops undefined", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[3,{"y":2,"z":1}]},"b":1}');
  });
});
