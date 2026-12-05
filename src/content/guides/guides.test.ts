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
    expect(guide.lead).toMatch(/^To get a printed Christmas postcard there before 25 December, order by 20 December for the Netherlands/);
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

describe("comparison guides", () => {
  it("lists every route with our computed price first among equals, and keeps the services that charge less", async () => {
    const { ourOffer, cheaperThanUs, COMPARE_HUB_PATH } = await import("./compare");
    const hub = guideFor(COMPARE_HUB_PATH)!;
    for (const market of ["europe", "uk", "us", "world"] as const) expect(hub.body).toContain(`**${ourOffer(market).price}**`);
    expect(ourOffer("europe").price).toBe(cardPriceTo("DE").price);
    expect(ourOffer("uk").price).toBe(cardPriceTo("GB").price);
    expect(ourOffer("us").price).toBe(cardPriceTo("US").price);
    expect(cheaperThanUs("us")).toEqual(expect.arrayContaining(["Postcard.bot", "Postagram"]));
    expect(cheaperThanUs("europe")).toContain("Touchnote membership");
    expect(hub.body).toContain("Postcard.bot");
    expect(hub.body).toContain("In this table, cheaper than us");
  });

  it("compares only like currencies and shows the difference", async () => {
    const { versusOurs } = await import("./compare");
    const base = { service: "X", product: "postcard", terms: "", source: { label: "", url: "https://x.test", checked: "2026-12-04" } } as const;
    expect(versusOurs({ ...base, market: "europe", amount: 349, currency: "EUR" })).toBe("€0.24 more");
    expect(versusOurs({ ...base, market: "europe", amount: 300, currency: "EUR" })).toBe("**€0.25 less**");
    expect(versusOurs({ ...base, market: "us", amount: 349, currency: "USD" })).toBe("same as ours");
    expect(versusOurs({ ...base, market: "world", amount: 300, currency: "USD" })).toBe("in US dollars, not compared");
  });

  it("never claims to be the cheapest, first or only", () => {
    for (const guide of allGuides().filter((g) => g.kind === "compare")) {
      const claims = [guide.description, guide.lead, guide.body, ...(guide.faq ?? []).map(([, a]) => a)].join("\n");
      expect(claims, guide.path).not.toMatch(/cheapest|lowest price|the only|the first/i);
    }
  });

  it("sources every competitor and stamp figure with a dated https link", async () => {
    const { COMPETITOR_OFFERS } = await import("./competitor-prices");
    const { STAMP_ROWS } = await import("./stamp-prices");
    for (const source of [...COMPETITOR_OFFERS.map((o) => o.source), ...STAMP_ROWS.flatMap((r) => r.sources)]) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it.each(["touchnote", "mypostcard", "moonpig"])("has a side-by-side page for %s", (slug) => {
    const guide = guideFor(`/compare/${slug}`)!;
    expect(guide.kind).toBe("compare");
    expect(guide.body).toContain(`| One postcard to `);
    expect(guide.body).toContain("may suit you better");
    expect(guide.sources?.length).toBeGreaterThan(0);
    expect(guideMarkdown(guide)).toContain("| --- |");
  });

  it("says where Touchnote's membership is cheaper and where MyPostcard costs the same", () => {
    expect(guideFor("/compare/touchnote")!.faq![0][1]).toMatch(/membership works out lower, at about €3 a card to Europe, paid/);
    expect(guideFor("/compare/mypostcard")!.faq![0][1]).toMatch(/It costs the same: \$3\.49 to the US/);
  });

  it("prints stamp prices in each operator's currency", async () => {
    const { stampMoney, STAMP_PRICES_PATH } = await import("./compare");
    expect(stampMoney(360, "GBP")).toBe("£3.60");
    expect(stampMoney(1000, "PLN")).toMatch(/^10,00\s*zł$/);
    const guide = guideFor(STAMP_PRICES_PATH)!;
    expect(guide.lead).toContain("£3.60");
    expect(guide.lead).toContain("€1.25");
    expect(guide.body).toContain("| Poland | Poczta Polska |");
  });
});

describe("membership rows", () => {
  it("calls a membership within a few cents of our price about the same, not cheaper", async () => {
    const { versusOurs, cheaperThanUs } = await import("./compare");
    const base = { service: "X membership", product: "postcard", qualifier: "about", terms: "", source: { label: "", url: "https://x.test", checked: "2026-12-04" } } as const;
    expect(versusOurs({ ...base, market: "uk", amount: 300, currency: "GBP" })).toBe("about the same");
    expect(versusOurs({ ...base, market: "europe", amount: 300, currency: "EUR" })).toBe("**about €0.25 less**");
    expect(cheaperThanUs("uk")).not.toContain("Touchnote membership");
  });
});

describe("how-to guides", () => {
  it("has a hub and one page per assistant, each registered", async () => {
    const { HOWTO_HUB_PATH, HOWTO_SLUGS, howtoGuidePath } = await import("./howto");
    expect(guideFor(HOWTO_HUB_PATH)?.kind).toBe("howto");
    for (const slug of HOWTO_SLUGS) expect(guideFor(howtoGuidePath(slug))?.kind, slug).toBe("howto");
  });

  it("points every client at our MCP URL with the same server name", async () => {
    const { SITE_URL } = await import("@/lib/site");
    const dev = guideFor("/how-to/connect-postcards-mcp-server")!;
    expect(dev.body).toContain(`claude mcp add --transport http postcards ${SITE_URL}/mcp`);
    expect(dev.body).toContain(`codex mcp add postcards --url ${SITE_URL}/mcp`);
    expect(dev.body).toContain(`"serverUrl": "${SITE_URL}/mcp"`);
    const claude = guideFor("/how-to/send-a-postcard-with-claude")!;
    expect(claude.body).toContain(`(https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=postcards&connectorUrl=${encodeURIComponent(`${SITE_URL}/mcp`)})`);
    // The main button goes to the setup steps until the prefilled install link has been clicked in a signed-in account.
    expect(claude.cta?.href).toBe("/how-to/send-a-postcard-with-claude#add-the-postcards-connector");
    expect(claude.body).toContain("## Add the postcards connector");
  });

  it("keeps fenced code blocks free of blank lines so Prose renders them", () => {
    for (const guide of allGuides()) {
      for (const block of guide.body.split("\n\n")) {
        const fences = (block.match(/```/g) ?? []).length;
        expect(fences % 2, `${guide.path}: ${block.slice(0, 60)}`).toBe(0);
      }
    }
  });

  it("never sends people to test mode", () => {
    for (const guide of allGuides()) expect(guide.body, guide.path).not.toMatch(/"test"|test mode|free test/i);
  });
});

describe("build story", () => {
  it("links every commit it cites to the public repository", async () => {
    const { STORY_PATH } = await import("./story");
    const guide = guideFor(STORY_PATH)!;
    const shas = [...guide.body.matchAll(/\[([0-9a-f]{7})\]\(([^)]+)\)/g)];
    expect(shas.length).toBeGreaterThanOrEqual(15);
    for (const [, sha, url] of shas) expect(url).toBe(`https://github.com/rtsy0/sendchristmaspostcard/commit/${sha}`);
  });

  it("says commit times are not deploy times and trailers are credit", async () => {
    const { STORY_PATH } = await import("./story");
    const body = guideFor(STORY_PATH)!.body;
    expect(body).toContain("not when it was deployed");
    expect(body).toContain("Trailers record credit");
    expect(body).not.toMatch(/the first (agent|business|service)|the only/i);
  });
});

describe("design pages", () => {
  it("lists exactly the registry's designs and frames, in gallery order", async () => {
    const { DESIGN_FACTS, FRAME_NAMES } = await import("./designs");
    const registryDesigns = designs.filter((d) => d.kind === "design").map(({ id, name, description, tags }) => ({ id, name, description, tags }));
    expect(DESIGN_FACTS.map(({ id, name, description, tags }) => ({ id, name, description, tags: [...tags] }))).toEqual(registryDesigns);
    expect([...FRAME_NAMES]).toEqual(designs.filter((d) => d.kind === "frame").map((d) => d.name).sort());
  });

  it("gives every design a product page with its own picture and Product markup", async () => {
    const { existsSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { DESIGN_FACTS, designGuidePath } = await import("./designs");
    for (const design of DESIGN_FACTS) {
      const guide = guideFor(designGuidePath(design.id))!;
      expect(guide.kind).toBe("design");
      expect(guide.product?.id).toBe(design.id);
      expect(existsSync(join(process.cwd(), "public", guide.image!.src)), guide.image!.src).toBe(true);
      expect(guide.cta?.href).toBe(`/create?design=${design.id}`);
      expect(guideMarkdown(guide)).toContain(`](https://sendchristmaspostcard.com/designs/${design.id}.png)`);
    }
  });

  it("puts the product URL on the design page and keeps the offer on the order form", async () => {
    const { productJsonLd } = await import("@/server/seo/jsonld");
    const { designGuidePath } = await import("./designs");
    const product = productJsonLd({ id: "robin", name: "Little Robin", description: "x", thumbnailUrl: "/designs/robin.png", url: designGuidePath("robin") });
    expect(product.url).toBe("https://sendchristmaspostcard.com/christmas-postcard-designs/robin");
    expect(product["@id"]).toBe("https://sendchristmaspostcard.com/christmas-postcard-designs/robin#product");
    expect(product.offers.url).toBe("https://sendchristmaspostcard.com/create?design=robin");
  });

  it("shows all designs on the hub", async () => {
    const { DESIGNS_HUB_PATH, designGuidePath, DESIGN_FACTS } = await import("./designs");
    const hub = guideFor(DESIGNS_HUB_PATH)!;
    expect(hub.gallery?.map((item) => item.href)).toEqual(DESIGN_FACTS.map((d) => designGuidePath(d.id)));
    expect(hub.gallery).toHaveLength(DESIGN_COUNT);
  });
});
