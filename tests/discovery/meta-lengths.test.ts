import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { BRAND } from "@/core/constants";
import { LOCALIZED_ROUTES } from "@/content/i18n/routes";

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn().mockResolvedValue(undefined),
}));

/**
 * Search engines cut descriptions after about 160 characters, and Bing Webmaster Tools reports any outside
 * 25–160 as an SEO issue. Titles past about 70 characters are cut in results too.
 */
const DESCRIPTION = { min: 25, max: 160 };
const TITLE_MAX = 70;

function fullTitle({ title }: Metadata): string {
  if (typeof title === "string") return `${title} | ${BRAND}`;
  if (title && typeof title === "object" && "absolute" in title) return title.absolute;
  throw new Error(`unexpected title: ${JSON.stringify(title)}`);
}

const staticPages: Record<string, () => Promise<{ metadata: Metadata }>> = {
  "/": () => import("@/app/(site)/page"),
  "/faq": () => import("@/app/(site)/faq/page"),
  "/pricing": () => import("@/app/(site)/pricing/page"),
  "/agents": () => import("@/app/(site)/agents/page"),
  "/auth": () => import("@/app/(site)/auth/page"),
  "/contact": () => import("@/app/(site)/contact/page"),
  "/create": () => import("@/app/(site)/create/page"),
  "/legal/terms": () => import("@/app/(site)/legal/terms/page"),
  "/legal/privacy": () => import("@/app/(site)/legal/privacy/page"),
  "/legal/imprint": () => import("@/app/(site)/legal/imprint/page"),
};

async function everyPage(): Promise<[string, Metadata][]> {
  const pages: [string, Metadata][] = [];
  for (const [path, load] of Object.entries(staticPages)) pages.push([path, (await load()).metadata]);
  const docs = await import("@/app/(site)/docs/[kind]/page");
  for (const kind of ["api", "mcp"]) {
    pages.push([`/docs/${kind}`, await docs.generateMetadata({ params: Promise.resolve({ kind }) } as never)]);
  }
  const localized = await import("@/app/(site)/[lang]/[slug]/page");
  for (const { lang, slug } of LOCALIZED_ROUTES) {
    pages.push([`/${lang}/${slug}`, await localized.generateMetadata({ params: Promise.resolve({ lang, slug }) } as never)]);
  }
  return pages;
}

describe("page titles and descriptions fit search results", () => {
  it(`keeps every description within ${DESCRIPTION.min}–${DESCRIPTION.max} characters and every title within ${TITLE_MAX}`, async () => {
    const problems: string[] = [];
    for (const [path, metadata] of await everyPage()) {
      const description = String(metadata.description ?? "");
      const length = [...description].length;
      if (length < DESCRIPTION.min || length > DESCRIPTION.max) problems.push(`${path}: description is ${length} characters`);
      const title = fullTitle(metadata);
      if ([...title].length > TITLE_MAX) problems.push(`${path}: title is ${[...title].length} characters ("${title}")`);
    }
    expect(problems).toEqual([]);
  }, 60_000);
});
