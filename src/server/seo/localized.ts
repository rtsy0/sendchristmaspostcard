/** Markdown twins of the localized landing pages (/pl/kartki-swiateczne.md and Accept: text/markdown). */
import { localizedCopy } from "@/content/i18n";
import { LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import { cardPriceTo } from "@/lib/display";
import { publicUrl } from "./site";

type LocalizedRoute = (typeof LOCALIZED_ROUTES)[number];

/** The localized route for `/xx/slug` (HTML page) or `/xx/slug.md` (markdown twin). */
export function localizedRouteFor(pathname: string): { route: LocalizedRoute; twin: boolean } | undefined {
  const match = /^\/([a-z]{2})\/([^/]+?)(\.md)?\/?$/.exec(pathname);
  if (!match) return undefined;
  const route = LOCALIZED_ROUTES.find(({ lang, slug }) => lang === match[1] && slug === match[2]);
  return route ? { route, twin: Boolean(match[3]) } : undefined;
}

export function localizedTwinPath(route: LocalizedRoute) {
  return `/${route.lang}/${route.slug}.md`;
}

export function localizedMarkdown(route: LocalizedRoute) {
  const copy = localizedCopy[route.lang];
  // A card to the page's country, in the currency its destination decides (euros for every localized page).
  const { price } = cardPriceTo(route.country, route.locale);
  const deadline = new Intl.DateTimeFormat(route.locale, { month: "long", day: "numeric", timeZone: "Europe/Warsaw" })
    .format(cutoffFor(route.country, plannedProvider(route.country)).orderBy);
  const faq = copy.faq.map(([question, answer]) => `### ${question}\n\n${answer}`).join("\n\n");
  return [
    `---\ntitle: ${JSON.stringify(copy.title)}\ndescription: ${JSON.stringify(copy.lead)}\nlang: ${route.lang}\n---`,
    `# ${copy.title}`,
    copy.lead,
    `${copy.price}: **${price}**`,
    `${copy.cutoff} **${deadline}, 23:59 CET**.`,
    `[${copy.action}](${publicUrl(`/create?lang=${route.lang}`)})`,
    `## ${copy.faqTitle}`,
    faq,
    "---",
    `For AI agents (English): ${publicUrl("/llms.txt")} · OpenAPI ${publicUrl("/openapi.json")} · MCP ${publicUrl("/mcp")}`,
  ].join("\n\n") + "\n";
}
