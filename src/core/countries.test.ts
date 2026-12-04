import { describe, expect, it } from "vitest";
import { BLOCKED_COUNTRIES, EUROPE_COUNTRIES } from "./constants";
import { COUNTRY_NAMES, addressRequirements, assertShippable, isValidCountry, zoneFor } from "./countries";
import { AppError } from "@/server/contracts";

describe("countries", () => {
  it("zones", () => {
    expect(zoneFor("DE")).toBe("europe");
    expect(zoneFor("gb")).toBe("europe");
    expect(zoneFor("US")).toBe("world");
    expect(zoneFor("JP")).toBe("world");
    for (const c of EUROPE_COUNTRIES) expect(zoneFor(c)).toBe("europe");
  });

  it("validates ISO codes", () => {
    expect(isValidCountry("DE")).toBe(true);
    expect(isValidCountry("de")).toBe(true);
    expect(isValidCountry("XK")).toBe(true);
    expect(isValidCountry("QQ")).toBe(false);
    expect(isValidCountry("DEU")).toBe(false);
    expect(isValidCountry("")).toBe(false);
  });

  it("assertShippable rejects blocked and unknown codes", () => {
    for (const c of [...BLOCKED_COUNTRIES, "ZZ", "EU", "x"]) {
      try {
        assertShippable(c);
        expect.unreachable(c);
      } catch (e) {
        expect(e).toBeInstanceOf(AppError);
        expect((e as AppError).code).toBe("country_not_supported");
      }
    }
    expect(() => assertShippable("ru")).toThrow(AppError);
    expect(() => assertShippable("US")).not.toThrow();
  });

  it("gives guidance for an unknown country without echoing the supplied code", () => {
    expect(() => assertShippable("ZZ")).toThrowError(expect.objectContaining({
      message: "The country field must be a known ISO 3166-1 alpha-2 code.",
      opts: expect.objectContaining({ field: "country", hint: expect.stringContaining("two-letter") }),
    }));
  });

  it("every Europe country is a valid code", () => {
    for (const c of EUROPE_COUNTRIES) expect(isValidCountry(c), c).toBe(true);
  });

  it("has English names", () => {
    expect(COUNTRY_NAMES.DE).toBe("Germany");
    expect(COUNTRY_NAMES.US).toBe("United States");
    expect(COUNTRY_NAMES.XK).toBe("Kosovo");
    expect(Object.keys(COUNTRY_NAMES).length).toBeGreaterThan(240);
    for (const code of Object.keys(COUNTRY_NAMES)) expect(isValidCountry(code)).toBe(true);
  });

  it("address requirements", () => {
    expect(addressRequirements("US")).toEqual({ postalCode: true, state: true });
    expect(addressRequirements("ca")).toEqual({ postalCode: true, state: true });
    expect(addressRequirements("AU")).toEqual({ postalCode: true, state: true });
    expect(addressRequirements("DE")).toEqual({ postalCode: true, state: false });
    expect(addressRequirements("HK")).toEqual({ postalCode: false, state: false });
    expect(addressRequirements("AE")).toEqual({ postalCode: false, state: false });
  });
});
