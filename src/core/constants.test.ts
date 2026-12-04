import { describe, expect, it } from "vitest";
import { frontProfileOf, printProfileFor, profilePixelSize } from "./constants";

describe("printProfileFor", () => {
  it("uses print.one's Deutsche Post geometry for German recipients", () => {
    expect(printProfileFor("printone", "a6", "DE")).toBe("printone_a6_de");
    expect(printProfileFor("printone", "a6", "de ")).toBe("printone_a6_de");
  });

  it("keeps the standard print.one geometry elsewhere and without a country", () => {
    expect(printProfileFor("printone", "a6", "NL")).toBe("printone_a6");
    expect(printProfileFor("printone", "a6")).toBe("printone_a6");
  });

  it("ignores the destination for local providers", () => {
    expect(printProfileFor("lob", "a6", "DE")).toBe("lob_4x6");
    expect(printProfileFor("stannp", "a6", "DE")).toBe("stannp_a6");
  });
});

describe("frontProfileOf", () => {
  it("shares the front artwork between destination variants of the same canvas", () => {
    expect(frontProfileOf("printone_a6_de")).toBe("printone_a6");
    expect(frontProfileOf("printone_a6")).toBe("printone_a6");
    expect(frontProfileOf("lob_4x6")).toBe("lob_4x6");
    expect(profilePixelSize("printone_a6_de", "portrait")).toEqual(profilePixelSize(frontProfileOf("printone_a6_de"), "portrait"));
  });
});
