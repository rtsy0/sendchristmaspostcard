import { afterEach, expect, it, vi } from "vitest";
import { quoteOrder } from "./service";

afterEach(() => vi.unstubAllEnvs());

it("uses the local cutoff only when the quote identifies a configured route", async () => {
  vi.stubEnv("LOB_TEST_API_KEY", "test_fixture");
  const local = await quoteOrder({ countries: ["US"], currency: "USD", mode: "test", format: "a6" });
  expect(local.lines[0]).toMatchObject({ orderBy: "2026-12-11T22:59:59.000Z", estimatedDeliveryDays: [5, 9] });
  expect(local.total.amount).toBe(399);

  const baseline = await quoteOrder({ countries: ["US"], currency: "USD", mode: "test" });
  expect(baseline.lines[0].orderBy).toBe("2026-12-08T22:59:59.000Z");
});
