import { afterEach, expect, it, vi } from "vitest";
import { quoteOrder } from "./service";

afterEach(() => vi.unstubAllEnvs());

it("uses the local cutoff only when the route is configured", async () => {
  vi.stubEnv("LOB_TEST_API_KEY", "test_fixture");
  const local = await quoteOrder({ countries: ["US"], mode: "test", format: "a6" });
  expect(local.lines[0]).toMatchObject({ orderBy: "2026-12-11T22:59:59.000Z", estimatedDeliveryDays: [5, 7] });
  expect(local.total.amount).toBe(349);

  vi.stubEnv("LOB_TEST_API_KEY", "");
  const baseline = await quoteOrder({ countries: ["US"], mode: "test", format: "a6" });
  expect(baseline.lines[0].orderBy).toBe("2026-12-08T22:59:59.000Z");
});

it("routes a quote without mode or format like a live A6 order", async () => {
  vi.stubEnv("LOB_LIVE_API_KEY", "live_fixture");
  vi.stubEnv("STANNP_API_KEY", "fixture");
  const q = await quoteOrder({ countries: ["US", "GB"] });
  expect(q.lines.map((l) => l.orderBy)).toEqual(["2026-12-11T22:59:59.000Z", "2026-12-16T22:59:59.000Z"]);
  expect(q.lines.map((l) => l.estimatedDeliveryDays)).toEqual([[5, 7], [3, 5]]);
});

it("accepts a currency for older clients but quotes in the destinations' currency", async () => {
  expect((await quoteOrder({ countries: ["DE"], currency: "PLN" })).total).toMatchObject({ amount: 325, currency: "EUR", formatted: "€3.25" });
  expect((await quoteOrder({ countries: ["US"], currency: "EUR" })).total).toMatchObject({ amount: 349, currency: "USD", formatted: "$3.49" });
  expect((await quoteOrder({ countries: ["GB"], currency: "USD" })).total).toMatchObject({ amount: 299, currency: "GBP", formatted: "£2.99" });
  expect((await quoteOrder({ countries: ["US", "GB"], currency: "GBP" })).total).toMatchObject({ amount: 674, currency: "EUR" });
});
