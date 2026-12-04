import { describe, expect, it } from "vitest";
import { designs } from "@/designs/registry";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import { cardPriceTo } from "@/lib/display";
import { allGuides, guideFor, guideRouteFor } from ".";
import { DESIGN_COUNT } from "./facts";
import { COUNTRY_PAGES } from "./countries";
import { guideMarkdown } from "@/server/seo/guides";

describe("guide registry", () => {
  it("has unique, clean paths", () => {
    const paths = allGuides().map((g) => g.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).toMatch(/^\/[a-z0-9-]+(\/[a-z0-9-]+)?$/);
  });

  it("finds a guide and its markdown twin", () => {
    expect(guideFor("/send-christmas-postcard-to/germany")?.title).toBe("Send a Christmas postcard to Germany");
    expect(guideRouteFor("/send-christmas-postcard-to/germany.md")?.twin).toBe(true);
    expect(guideRouteFor("/send-christmas-postcard-to/germany/")?.twin).toBe(false);
    expect(guideRouteFor("/send-christmas-postcard-to/narnia")).toBeUndefined();
  });

  it("keeps titles and descriptions inside what search results show", () => {
    for (const guide of allGuides()) {
      expect(guide.description.length, guide.path).toBeGreaterThanOrEqual(25);
      expect(guide.description.length, guide.path).toBeLessThanOrEqual(160);
      expect((guide.metaTitle ?? `${guide.title} | Send Christmas Postcard`).length, guide.path).toBeLessThanOrEqual(70);
    }
  });

  it("counts the designs the registry really has", () => {
    expect(designs.filter((d) => d.kind === "design").length).toBe(DESIGN_COUNT);
  });
});

describe("country guides", () => {
  it.each(COUNTRY_PAGES.map((p) => [p.code, p.slug] as const))("%s shows the computed price and order-by date", (code, slug) => {
    const guide = guideFor(`/send-christmas-postcard-to/${slug}`)!;
    const { price } = cardPriceTo(code);
    const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/Warsaw" })
      .format(cutoffFor(code, plannedProvider(code)).orderBy);
    expect(guide.lead).toContain(price);
    expect(guide.body).toContain(day);
    expect(guideMarkdown(guide)).toContain(day);
  });

  it("says the US card is printed in the US and mailed with USPS", () => {
    const md = guideMarkdown(guideFor("/send-christmas-postcard-to/united-states")!);
    expect(md).toContain("$3.49");
    expect(md).toContain("printed in the US and mailed with USPS First-Class Mail");
    expect(md).toContain("11 December");
  });

  it("says a German card is printed in the Netherlands and delivered by Deutsche Post", () => {
    const md = guideMarkdown(guideFor("/send-christmas-postcard-to/germany")!);
    expect(md).toContain("€3.25");
    expect(md).toContain("printed in the Netherlands, posted with PostNL and delivered by Deutsche Post");
    expect(md).toContain("German (Frohe Weihnachten)");
  });

  it("makes every link in the markdown twin absolute", () => {
    const md = guideMarkdown(guideFor("/send-christmas-postcard-to/france")!);
    expect(md).not.toMatch(/\]\(\//);
    expect(md).toContain("](https://sendchristmaspostcard.com/pricing)");
  });

  it("never mentions a test mode", () => {
    for (const guide of allGuides()) expect(guideMarkdown(guide)).not.toMatch(/test mode|free trial/i);
  });
});

describe("deadlines hub", () => {
  it("leads with every order-by date from the cutoff tables", async () => {
    const { christmasCutoffs } = await import("@/core/cutoffs");
    const { longDate } = await import("@/lib/display");
    const guide = guideFor("/christmas-mailing-deadlines")!;
    for (const { orderBy } of christmasCutoffs()) {
      expect(guide.lead).toContain(longDate(orderBy).replace(/^\w+ /, ""));
      expect(guide.body).toContain(longDate(orderBy));
    }
    expect(guide.lead).toMatch(/^To get a printed Christmas postcard there before 25 December, order by \*\*20 December\*\* for the Netherlands/);
  });

  it("links countries that have their own page", () => {
    expect(guideFor("/christmas-mailing-deadlines")!.body).toContain("[Germany](/send-christmas-postcard-to/germany)");
  });
});

describe("carrier deadline pages", () => {
  it("has a page for every carrier with published card dates, each sourced", async () => {
    const { CARRIER_DEADLINES } = await import("./posting-deadlines");
    for (const carrier of CARRIER_DEADLINES) {
      const guide = allGuides().find((g) => g.kind === "deadlines" && g.path !== "/christmas-mailing-deadlines" && g.sources?.[0]?.url === carrier.source.url);
      expect(guide, carrier.operator).toBeDefined();
      expect(guide!.lead).toContain(carrier.operator);
    }
  });

  it("compares Deutsche Post's dates abroad with ours", () => {
    const md = guideMarkdown(guideFor("/christmas-mailing-deadlines/germany")!);
    expect(md).toContain("| Outside Europe | Wednesday 25 November (Briefe und Postkarten) | 8 December (11 December to the US) |");
    expect(md).toContain("| Europe | Wednesday 9 December (Briefe und Postkarten) | 15–20 December, by country |");
  });

  it("says 'before' where the operator does", () => {
    expect(guideFor("/christmas-mailing-deadlines/spain")!.body).toContain("Before Monday 14 December");
  });

  it("links every carrier page from the hub", () => {
    const hub = guideFor("/christmas-mailing-deadlines")!;
    for (const guide of allGuides().filter((g) => g.kind === "deadlines" && g.path !== hub.path)) expect(hub.body).toContain(`(${guide.path})`);
  });
});
