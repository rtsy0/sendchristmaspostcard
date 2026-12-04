import { describe, expect, it } from "vitest";
import { publicError, inputError } from "./input-errors";
import { CardSchema, FORMAT_ONLY_A6, PrepareInputSchema, QuoteInputSchema, hasOfferedFormat } from "./schemas";

const card = { front: { type: "design", designId: "gilded-greeting" }, message: "Merry Christmas" };
const recipients = [{ address: { name: "R", line1: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" } }];

function problemFor(schema: typeof PrepareInputSchema | typeof QuoteInputSchema, input: unknown) {
  const parsed = schema.safeParse(input);
  expect(parsed.success).toBe(false);
  return publicError(inputError(parsed.error?.issues[0]));
}

describe("format (A6 only)", () => {
  it("defaults to a6 when omitted and still accepts an explicit a6", () => {
    expect(CardSchema.parse(card).format).toBe("a6");
    expect(PrepareInputSchema.parse({ mode: "test", card, recipients }).card.format).toBe("a6");
    expect(CardSchema.parse({ ...card, format: "a6", orientation: "portrait" })).toMatchObject({ format: "a6", orientation: "portrait" });
    expect(QuoteInputSchema.parse({ countries: ["DE"], format: "a6" }).format).toBe("a6");
  });

  it("rejects the retired square format with an agent-friendly problem", () => {
    const prepare = problemFor(PrepareInputSchema, { mode: "test", card: { ...card, format: "square" }, recipients });
    expect(prepare).toEqual({
      status: 400,
      details: {
        code: "validation_failed", message: FORMAT_ONLY_A6, field: "card.format", retryable: false,
        hint: 'Omit format or set it to "a6". Use orientation ("landscape" or "portrait") to turn the card.',
      },
    });
    expect(FORMAT_ONLY_A6).toBe("Only A6 (148×105 mm) postcards are offered.");
    const quote = problemFor(QuoteInputSchema, { countries: ["DE"], format: "square" });
    expect(quote.details).toMatchObject({ code: "validation_failed", message: FORMAT_ONLY_A6, field: "format" });
  });

  it("tells stored cards in a retired format apart", () => {
    expect(hasOfferedFormat({ ...CardSchema.parse(card) })).toBe(true);
    expect(hasOfferedFormat({ ...CardSchema.parse(card), format: "square" })).toBe(false);
  });
});
