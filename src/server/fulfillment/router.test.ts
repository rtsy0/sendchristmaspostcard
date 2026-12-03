import { describe, expect, it } from "vitest";
import { routeFor, routeOrder } from "./router";

const all = () => true;
const onlyPrintone = (p: string) => p === "printone";

describe("routeFor", () => {
  it("US a6 → lob when configured", () => {
    expect(routeFor("US", "a6", "live", all)).toBe("lob");
  });

  it("square always → printone", () => {
    expect(routeFor("US", "square", "live", all)).toBe("printone");
    expect(routeFor("GB", "square", "test", all)).toBe("printone");
  });

  it("falls back to printone when the local provider is not configured", () => {
    expect(routeFor("US", "a6", "live", onlyPrintone)).toBe("printone");
    expect(routeFor("GB", "a6", "live", onlyPrintone)).toBe("printone");
  });

  it("GB a6 → stannp", () => {
    expect(routeFor("GB", "a6", "live", all)).toBe("stannp");
  });

  it("other countries → printone; codes are normalized", () => {
    expect(routeFor("DE", "a6", "live", all)).toBe("printone");
    expect(routeFor(" us ", "a6", "test", all)).toBe("lob");
    expect(routeFor("gb", "a6", "test", all)).toBe("stannp");
  });

  it("asks about the provider for the given mode", () => {
    const seen: string[] = [];
    routeFor("US", "a6", "test", (p, m) => {
      seen.push(`${p}:${m}`);
      return true;
    });
    expect(seen).toEqual(["lob:test"]);
  });

  it("defaults to providerConfigured (env) when no checker is passed", () => {
    // print.one is always configured, so an unknown destination routes there regardless of env.
    expect(routeFor("FR", "a6", "live")).toBe("printone");
  });
});

describe("routeOrder", () => {
  it("returns one provider per country, in input order", () => {
    expect(routeOrder(["US", "DE", "GB", "US"], "a6", "live", all)).toEqual(["lob", "printone", "stannp", "lob"]);
    expect(routeOrder(["US", "GB"], "square", "live", all)).toEqual(["printone", "printone"]);
  });
});
