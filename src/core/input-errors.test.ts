import { describe, expect, it } from "vitest";
import { addressRequirementError, publicError, inputError } from "./input-errors";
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

describe("recipient address guidance", () => {
  const us = { name: "R", line1: "1 Example Road", city: "Springfield", postalCode: "00000", country: "US" };
  const prepare = (address: Record<string, unknown>) => ({ mode: "test", card, recipients: [{ address }] });

  it("names the missing state, its format and the misnamed key", () => {
    expect(addressRequirementError(prepare({ ...us, state: "CA" }))).toBeUndefined();
    const error = publicError(addressRequirementError(prepare({ ...us, region: "CA" })));
    expect(error).toEqual({
      status: 400,
      details: {
        code: "validation_failed", field: "recipients.0.address.state", retryable: false,
        message: "recipients.0.address.state is required for US addresses (2-letter state code, e.g. CA).",
        hint: expect.stringContaining('Rename "region" to "state"'),
      },
    });
  });

  it("asks for a missing postal code without hinting when no alias is present", () => {
    const de = { name: "R", line1: "1 Example Road", city: "Berlin", country: "DE" };
    const error = publicError(addressRequirementError(prepare(de)));
    expect(error.details).toMatchObject({
      code: "validation_failed", field: "recipients.0.address.postalCode",
      message: "recipients.0.address.postalCode is required for DE addresses (postal code).",
    });
    expect(error.details.hint).not.toMatch(/Rename/);
    expect(publicError(addressRequirementError(prepare({ ...de, zip: "10115" }))).details.hint).toContain('Rename "zip" to "postalCode"');
  });

  it("leaves unknown or unshippable countries to the country check", () => {
    expect(addressRequirementError(prepare({ ...us, state: undefined, country: "XX" }))).toBeUndefined();
    expect(addressRequirementError({})).toBeUndefined();
  });

  it("turns schema issues on address fields into field-specific messages", () => {
    const input = prepare({ name: "R", street: "1 Example Road", city: "Berlin", postalCode: "10115", country: "DE" });
    const parsed = PrepareInputSchema.safeParse(input);
    expect(parsed.success).toBe(false);
    const error = publicError(inputError(parsed.error?.issues[0], undefined, input));
    expect(error.details).toMatchObject({
      code: "validation_failed", field: "recipients.0.address.line1",
      message: "recipients.0.address.line1 is required (street and house number).",
      hint: expect.stringContaining('Rename "street" to "line1"'),
    });
    const country = prepare({ ...us, state: "CA", country: "USA" });
    const countryIssue = PrepareInputSchema.safeParse(country).error?.issues[0];
    expect(publicError(inputError(countryIssue, undefined, country)).details).toMatchObject({
      field: "recipients.0.address.country",
      message: "recipients.0.address.country must be a 2-letter ISO 3166-1 alpha-2 country code, e.g. US.",
    });
  });
});
