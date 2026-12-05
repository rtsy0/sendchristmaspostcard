/** Every guide page, by path. The HTML routes, markdown twins, sitemap, proxy and llms.txt all read this list. */
import { compareHubGuide, RIVALS, rivalGuide, stampPricesGuide } from "./compare";
import { COUNTRY_PAGES, countryGuide, countryHubGuide } from "./countries";
import { chatgptGuide, claudeGuide, devToolsGuide, howtoHubGuide } from "./howto";
import { countryDeadlineGuide, deadlinesHubGuide } from "./deadlines";
import { DESIGN_FACTS, designGuide, designsHubGuide } from "./designs";
import { CARRIER_DEADLINES } from "./posting-deadlines";
import { storyGuide } from "./story";
import type { Guide, GuideKind } from "./types";

export type { Guide, GuideKind, GuideSource } from "./types";

let cache: Map<string, Guide> | undefined;

function registry(): Map<string, Guide> {
  if (!cache) {
    const guides: Guide[] = [
      deadlinesHubGuide(), ...CARRIER_DEADLINES.map(countryDeadlineGuide),
      countryHubGuide(), ...COUNTRY_PAGES.map(countryGuide),
      compareHubGuide(), ...RIVALS.map(rivalGuide), stampPricesGuide(),
      howtoHubGuide(), claudeGuide(), chatgptGuide(), devToolsGuide(),
      storyGuide(),
      designsHubGuide(), ...DESIGN_FACTS.map(designGuide),
    ];
    cache = new Map(guides.map((guide) => [guide.path, guide]));
    if (cache.size !== guides.length) throw new Error("Two guides share a path");
  }
  return cache;
}

export function allGuides(): Guide[] {
  return [...registry().values()];
}

export function guidesOfKind(kind: GuideKind): Guide[] {
  return allGuides().filter((guide) => guide.kind === kind);
}

/** The guide at `path` ("/send-christmas-postcard-to/germany"), if any. */
export function guideFor(path: string): Guide | undefined {
  return registry().get(path.length > 1 ? path.replace(/\/$/, "") : path);
}

/** The guide for `/x` or its markdown twin `/x.md`. */
export function guideRouteFor(pathname: string): { guide: Guide; twin: boolean } | undefined {
  const twin = pathname.endsWith(".md");
  const guide = guideFor(twin ? pathname.slice(0, -3) : pathname);
  return guide ? { guide, twin } : undefined;
}

export const guideTwinPath = (guide: Guide) => `${guide.path}.md`;

/** Titles for related links that point at regular pages rather than guides. */
const PAGE_TITLES: Record<string, string> = {
  "/": "Send Christmas Postcard",
  "/pricing": "Prices and Christmas order-by dates",
  "/agents": "Send Christmas Postcard for AI agents",
  "/faq": "Questions and answers",
  "/docs/mcp": "MCP quickstart",
  "/docs/api": "REST API quickstart",
};

export function relatedTitle(path: string): string {
  return guideFor(path)?.title ?? PAGE_TITLES[path] ?? path;
}

/** Breadcrumb trail: Home, the section hub (when the guide isn't the hub), the guide. */
export function guideCrumbs(guide: Guide): { name: string; path: string }[] {
  const hub = `/${guide.path.split("/")[1]}`;
  const crumbs = [{ name: "Home", path: "/" }];
  const hubGuide = hub !== guide.path ? guideFor(hub) : undefined;
  if (hubGuide) crumbs.push({ name: hubGuide.crumb ?? hubGuide.title, path: hub });
  crumbs.push({ name: guide.crumb ?? guide.title, path: guide.path });
  return crumbs;
}
