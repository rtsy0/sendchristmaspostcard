/** Markdown twins of the guide pages (/send-christmas-postcard-to/germany.md and Accept: text/markdown). */
import { guideTwinPath, relatedTitle, type Guide } from "@/content/guides";
import { publicUrl } from "./site";

/** Relative links in our own markdown become absolute, so an agent can follow them from a saved copy. */
function absolute(markdown: string) {
  return markdown.replace(/\]\((\/[^)]*)\)/g, (_m, path: string) => `](${publicUrl(path)})`);
}

export function guideMarkdown(guide: Guide): string {
  const related = (guide.related ?? []).map((path) => `- [${relatedTitle(path)}](${publicUrl(path)})`);
  const parts = [
    `---\ntitle: ${JSON.stringify(guide.title)}\ndescription: ${JSON.stringify(guide.description)}\nurl: ${publicUrl(guide.path)}\nupdated: ${guide.updated}\n---`,
    `# ${guide.title}`,
    guide.lead,
    guide.image ? `![${guide.image.alt}](${guide.image.src})` : "",
    guide.body,
    guide.faq?.length ? `## Frequently asked questions\n\n${guide.faq.map(([q, a]) => `### ${q}\n\n${a}`).join("\n\n")}` : "",
    guide.sources?.length ? `## Sources\n\n${guide.sources.map((s) => `- [${s.label}](${s.url}), checked ${s.checked}`).join("\n")}` : "",
    guide.cta ? `[${guide.cta.label}](${guide.cta.href})` : "",
    related.length ? `## See also\n\n${related.join("\n")}` : "",
    `---\n\nLast checked ${guide.updated}. Markdown version of ${publicUrl(guide.path)}. For AI agents: ${publicUrl("/llms.txt")} · MCP ${publicUrl("/mcp")} · OpenAPI ${publicUrl("/openapi.json")}`,
  ];
  return `${absolute(parts.filter(Boolean).join("\n\n"))}\n`;
}

export { guideTwinPath };
