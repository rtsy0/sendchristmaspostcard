import { createHash } from "node:crypto";
import { DISCOVERY_PATHS as PATHS, SITE_NAME, SKILL_DESCRIPTION, SKILL_NAME, publicUrl, serviceDescription } from "./site";
import { listedToolNames } from "@/agent/tool-specs";
import { mppEnabled } from "@/server/payments/mpp";
import { SKILL_MARKDOWN } from "./content";

const skillExamples = [
  "Send a Christmas postcard with my photo to a friend.",
  "Check whether a Christmas postcard to Germany will arrive in time.",
  "Prepare a postcard and show me the front and back.",
];

export function agentCard() {
  return {
    name: SITE_NAME,
    description: serviceDescription(mppEnabled()),
    url: publicUrl(PATHS.mcp),
    version: "1.0.0",
    provider: { organization: SITE_NAME, url: publicUrl("/") },
    documentationUrl: publicUrl("/agents"),
    iconUrl: publicUrl("/favicon.ico"),
    supportedInterfaces: [
      {
        url: publicUrl(PATHS.mcp),
        protocolBinding: "https://modelcontextprotocol.io/specification/2025-11-25",
        protocolVersion: "2025-11-25",
      },
      {
        url: publicUrl("/api/v1/designs"),
        protocolBinding: publicUrl(PATHS.openApi),
        protocolVersion: "1",
      },
    ],
    capabilities: {},
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["application/json", "image/png", "image/jpeg"],
    skills: [{
      id: "send_christmas_postcard",
      name: "Send a Christmas postcard",
      description: SKILL_DESCRIPTION,
      tags: ["Christmas", "postcards", "postal mail"],
      examples: skillExamples,
    }],
  };
}

export const LINKSET_MEDIA_TYPE = 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

export function apiCatalog() {
  const rest = publicUrl("/api/v1/designs");
  const mcp = publicUrl(PATHS.mcp);
  return {
    linkset: [
      {
        anchor: publicUrl(PATHS.apiCatalog),
        item: [{ href: rest }, { href: mcp }],
      },
      {
        anchor: rest,
        "service-desc": [{ href: publicUrl(PATHS.openApi), type: "application/json" }],
        "service-doc": [{ href: publicUrl("/docs/api.md"), type: "text/markdown" }],
      },
      {
        anchor: mcp,
        "service-desc": [{ href: publicUrl(PATHS.mcpCard), type: "application/json" }],
        "service-doc": [{ href: publicUrl("/docs/mcp.md"), type: "text/markdown" }],
      },
    ],
  };
}

export function ardManifest() {
  const domain = new URL(publicUrl("/")).hostname;
  const mpp = mppEnabled();
  return {
    entries: [
      {
        identifier: `urn:air:${domain}:postcards:mcp`,
        displayName: `${SITE_NAME} MCP server`,
        type: "application/mcp-server-card+json",
        url: publicUrl(PATHS.mcpCard),
        description: serviceDescription(mpp),
        capabilities: listedToolNames(mpp),
        representativeQueries: skillExamples,
      },
      {
        identifier: `urn:air:${domain}:postcards:rest`,
        displayName: `${SITE_NAME} REST API`,
        type: "application/vnd.oai.openapi+json",
        url: publicUrl(PATHS.openApi),
        description: mpp
          ? "OpenAPI contract for guest postcard quotes, orders, checkout and machine payments (MPP)."
          : "OpenAPI contract for guest postcard quotes, orders and checkout.",
        representativeQueries: [
          "Get the price for sending a Christmas postcard to the US.",
          "Get a Stripe Checkout link for a prepared postcard order.",
          ...mpp ? ["Pay for a prepared postcard order with a Machine Payments Protocol credential."] : [],
        ],
      },
      {
        identifier: `urn:air:${domain}:postcards:skill`,
        displayName: "Send a Christmas postcard",
        type: "application/agent-skills+md",
        url: publicUrl(PATHS.skill),
        description: SKILL_DESCRIPTION,
        representativeQueries: skillExamples,
      },
    ],
  };
}

export function skillsIndex() {
  const digest = createHash("sha256").update(SKILL_MARKDOWN, "utf8").digest("hex");
  return {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: [{
      name: SKILL_NAME,
      description: SKILL_DESCRIPTION,
      type: "skill-md",
      url: PATHS.skill,
      digest: `sha256:${digest}`,
    }],
  };
}

export function robotsText() {
  return `User-agent: *
Allow: /
Content-Signal: search=yes, ai-input=yes, ai-train=no

Sitemap: ${publicUrl(PATHS.sitemap)}
Agentmap: ${publicUrl(PATHS.ard)}
`;
}

export function sitemapXml() {
  const translated = ["/", ...LOCALIZED_ROUTES.map(({ lang }) => localizedPath(lang))];
  const pages = [...translated, "/faq", "/pricing", "/agents", "/docs/api", "/docs/mcp", "/auth", "/contact", "/legal/terms", "/legal/privacy", "/legal/imprint"];
  const links = Object.entries(languageAlternates()).map(([lang, path]) =>
    `<xhtml:link rel="alternate" hreflang="${lang}" href="${publicUrl(path)}"/>`).join("");
  const urls = [
    ...pages.map((path) => `  <url><loc>${publicUrl(path)}</loc>${translated.includes(path) ? links : ""}</url>`),
    // Guides carry the day their facts were last checked, so lastmod only moves when the content does.
    // Design pages also list their pictures, so image search can find each card front.
    ...allGuides().map((guide) => {
      const images = [guide.image, ...(guide.gallery ?? []).map((item) => item.image)].filter((image) => image !== undefined)
        .map((image) => `<image:image><image:loc>${publicUrl(image.src)}</image:loc></image:image>`).join("");
      return `  <url><loc>${publicUrl(guide.path)}</loc><lastmod>${guide.updated}</lastmod>${images}</url>`;
    }),
  ].join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls}
</urlset>
`;
}
import { allGuides } from "@/content/guides";
import { languageAlternates, localizedPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
