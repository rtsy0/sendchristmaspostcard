import { describe, expect, it } from "vitest";
import { testModeAllowed } from "./test-mode";

describe("testModeAllowed", () => {
  it("refuses test mode on production", () => {
    expect(testModeAllowed("production")).toBe(false);
  });
  it.each(["preview", "development", "", undefined])("allows test mode in %j", (env) => {
    expect(testModeAllowed(env)).toBe(true);
  });
});
