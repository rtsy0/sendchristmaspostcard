import { afterEach, expect, it, vi } from "vitest";
import { quoteOrder } from "./service";

afterEach(() => vi.unstubAllEnvs());

it("uses the local cutoff only when the route is configured", async () => {
  vi.stubEnv("LOB_TEST_API_KEY", "test_fixture");
  const local = await quoteOrder({ countries: ["US"], currency: "USD", mode: "test", format: "a6" });
  expect(local.lines[0]).toMatchObject({ orderBy: "2026-12-11T22:59:59.000Z", estimatedDeliveryDays: [5, 7] });
  expect(local.total.amount).toBe(349);

  vi.stubEnv("LOB_TEST_API_KEY", "");
  const baseline = await quoteOrder({ countries: ["US"], currency: "USD", mode: "test", format: "a6" });
  expect(baseline.lines[0].orderBy).toBe("2026-12-08T22:59:59.000Z");
});

it("routes a quote without mode or format like a live A6 order", async () => {
  vi.stubEnv("LOB_LIVE_API_KEY", "live_fixture");
  vi.stubEnv("STANNP_API_KEY", "fixture");
  const q = await quoteOrder({ countries: ["US", "GB"], currency: "EUR" });
  expect(q.lines.map((l) => l.orderBy)).toEqual(["2026-12-11T22:59:59.000Z", "2026-12-16T22:59:59.000Z"]);
  expect(q.lines.map((l) => l.estimatedDeliveryDays)).toEqual([[5, 7], [3, 5]]);
});
