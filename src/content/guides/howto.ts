/**
 * "Send a postcard with your AI assistant" pages: how to connect Claude, ChatGPT and developer tools to our MCP
 * server, then what to ask. Every setup step comes from the vendor's own documentation, read on 2026-12-04 (our
 * research notes, kept outside the repo, also mark what was tested). Steps and plan limits the research marked
 * unverified or inferred are left out or worded as untested. Vendor UIs change often: re-read the sources (each
 * page lists them) before bumping GUIDES_UPDATED.
 *
 * Fenced code blocks must not contain blank lines (Prose splits blocks on them).
 */
import { SITE_URL } from "@/lib/site";
import { ourOffer } from "./compare";
import { DESIGN_COUNT, GUIDES_UPDATED, MAX_RECIPIENTS } from "./facts";
import type { Guide, GuideSource } from "./types";

export const HOWTO_HUB_PATH = "/how-to";
export const howtoGuidePath = (slug: string) => `${HOWTO_HUB_PATH}/${slug}`;

const checked = "2026-12-04";
const MCP_URL = `${SITE_URL}/mcp`;
/** What people name the connector in Claude and ChatGPT. Config files and CLIs keep the identifier `postcards`. */
const CONNECTOR_NAME = "Send Christmas Postcard";
/** Opens Claude's "Add custom connector" dialog filled in (tested once in a signed-in account, 2026-12-05). */
const CLAUDE_PREFILL = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent(CONNECTOR_NAME)}&connectorUrl=${encodeURIComponent(MCP_URL)}`;

const SOURCES = {
  claudeConnectors: { label: "Claude Help Center: custom connectors using remote MCP", url: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp", checked },
  claudeUnlisted: { label: "Claude docs: add an unlisted connector", url: "https://claude.com/docs/connectors/custom/add-unlisted", checked },
  claudeInstallLink: { label: "Claude docs: directory and custom connectors (install links)", url: "https://claude.com/docs/connectors/building/directory-vs-custom", checked },
  claudeCode: { label: "Claude Code docs: MCP", url: "https://code.claude.com/docs/en/mcp", checked },
  chatgptCustom: { label: "OpenAI Help Center: connecting custom MCP servers in ChatGPT", url: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt", checked },
  chatgptPlugins: { label: "OpenAI Help Center: plugins in ChatGPT", url: "https://help.openai.com/en/articles/20001256-plugins-in-chatgpt", checked },
  codex: { label: "OpenAI: extend Codex with MCP", url: "https://learn.chatgpt.com/docs/extend/mcp", checked },
  grokBuild: { label: "Grok Build docs: MCP", url: "https://docs.grok.com/build/agents-window/mcp", checked },
  grokRename: { label: "Cursor forum: Cursor is now Grok Build", url: "https://forum.cursor.com/t/cursor-is-now-grok-build/179623", checked },
  vscode: { label: "VS Code docs: MCP servers", url: "https://code.visualstudio.com/docs/agent-customization/mcp-servers", checked },
  copilotPolicy: { label: "GitHub docs: MCP in Copilot", url: "https://docs.github.com/en/copilot/concepts/context/mcp", checked },
  devin: { label: "Devin docs: Devin Local customizations", url: "https://docs.devin.ai/desktop/devin-local/customizations", checked },
  geminiCli: { label: "Gemini CLI docs: MCP servers", url: "https://geminicli.com/docs/tools/mcp-server/", checked },
  antigravity: { label: "Antigravity docs: MCP", url: "https://antigravity.google/docs/mcp", checked },
} satisfies Record<string, GuideSource>;

const prices = () => `${ourOffer("europe").price} to Europe, ${ourOffer("uk").price} to the UK and ${ourOffer("us").price} to the US`;

const WHAT_IT_DOES = () => [
  `- **Picks the front:** one of ${DESIGN_COUNT} original Christmas designs, or your own photo.`,
  "- **Checks price and timing:** the price per card, postage and VAT included, and the order-by date for Christmas.",
  "- **Shows you both sides:** a preview of the front and of every back, with your message and the address.",
  "- **Gives you a payment link:** you pay on Stripe's checkout page. Nothing is charged before that.",
  "- **Tracks or cancels the order:** it can check where your cards are, or cancel before printing for a full refund.",
].join("\n");

const ASK_EXAMPLES = [
  "- \"Send a Christmas postcard to my aunt in Munich with the robin design. Sign it from all of us.\"",
  `- "What would it cost to send cards to five friends in the UK and the US, and when do I need to order?"`,
  "- \"Make a postcard from the photo at this link for my grandparents in Kraków, with a short message in Polish.\"",
].join("\n");

const PAYMENT_ANSWER = "No. Your assistant only gets a payment link. You pay on Stripe's checkout page, and your card details never reach the assistant or us.";

/** The hub: which assistant, and what to ask. */
export function howtoHubGuide(): Guide {
  const body = [
    "## What your assistant can do",
    WHAT_IT_DOES(),
    "## Pick your assistant",
    [
      "| Assistant | How you connect | Plans |",
      "| --- | --- | --- |",
      `| [Claude](${howtoGuidePath("send-a-postcard-with-claude")}) (web and desktop, then mobile) | Add a custom connector, no sign-in | Every plan, including Free (one custom connector). On Team and Enterprise, an owner adds it |`,
      `| [ChatGPT](${howtoGuidePath("send-a-postcard-with-chatgpt")}) (web) | Add a custom MCP server | Business, Enterprise and Edu |`,
      `| [Claude Code, Codex, Cursor, VS Code and other developer tools](${howtoGuidePath("connect-postcards-mcp-server")}) | One command or a few lines of config | See each tool |`,
    ].join("\n"),
    "## What to ask",
    ASK_EXAMPLES,
    "For your own photo, give your assistant a public link to it. A photo attached to the chat can't be passed on; to upload one from your device, use the order form.",
    "## No AI assistant?",
    `The [order form](/create) takes about two minutes: pick a design, write your message, add up to ${MAX_RECIPIENTS} addresses, preview both sides and pay.`,
  ].join("\n\n");

  return {
    kind: "howto",
    path: HOWTO_HUB_PATH,
    title: "Send a postcard with your AI assistant",
    crumb: "AI assistants",
    metaTitle: "Send a Christmas Postcard with Claude, ChatGPT or Any AI Agent",
    description: `Connect Claude, ChatGPT or a developer tool to our postcard server, then ask it to send a real printed Christmas card. ${ourOffer("europe").price} to Europe with postage.`,
    lead: `Your AI assistant can send a real printed Christmas postcard for you: it picks a design, checks the price and date, shows you both sides and hands you a payment link. Cards cost ${prices()}, postage included.`,
    body,
    faq: [
      ["Does my assistant see my payment details?", PAYMENT_ANSWER],
      ["Do I need an account or an API key?", "No. The postcard server needs no sign-in or key, and neither does the checkout."],
      ["Can I change my mind after paying?", "Yes. You or your assistant can cancel the order until it goes to print, and you get the full amount back."],
    ],
    related: ["/agents", "/compare", "/christmas-mailing-deadlines"],
    cta: { label: "Or start a card on the website", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

export function claudeGuide(): Guide {
  const body = [
    "## Add the connector",
    `**Quick way:** while signed in to Claude on the web, open [Anthropic's install link for the connector](${CLAUDE_PREFILL}). It opens the **Add custom connector** dialog with the name and address filled in. Check that the address is \`${MCP_URL}\`, then follow the dialog. If it doesn't open, add the connector by hand:`,
    [
      "- Open **Customize > Connectors** on claude.ai or in the desktop app.",
      "- Click **+ Add**, then **Add custom connector**.",
      `- Enter the server URL \`${MCP_URL}\` and click **Continue**.`,
      `- Set the name to \`${CONNECTOR_NAME}\`.`,
      "- Under **Sign-in method**, choose **No sign-in** (some versions call it **Authentication**).",
      "- Click **Add**. If the connector then shows **Connect**, click it.",
    ].join("\n"),
    [
      "| Field | Value |",
      "| --- | --- |",
      `| Server URL | \`${MCP_URL}\` |`,
      `| Name | \`${CONNECTOR_NAME}\` |`,
      "| Sign-in method | No sign-in |",
    ].join("\n"),
    "On the Free plan you can add one custom connector. On Team and Enterprise, an owner adds it under **Organization settings > Connectors** (**Add**, then **Custom**, then **Web**), and members click **Connect**. Once added, it works on the web, in the desktop app and in the mobile app; add it on the web or desktop first.",
    "## Send your first card",
    `In a chat, click **+**, then **Connectors** (some accounts show **Plugins**), and check that **${CONNECTOR_NAME}** is on. Then ask, for example:`,
    ASK_EXAMPLES,
    `Claude shows you designs, checks the price (${prices()}) and the order-by date, prepares previews of both sides, and gives you a payment link. You pay on Stripe's checkout page; we print and post the card.`,
    "## Claude Code",
    "For one project:",
    `\`\`\`\nclaude mcp add --transport http postcards ${MCP_URL}\n\`\`\``,
    "For all your projects, add `--scope user`. Check it with `claude mcp get postcards` or `/mcp`. Connectors you add on claude.ai also show up in Claude Code when it is signed in with a claude.ai subscription.",
  ].join("\n\n");

  return {
    kind: "howto",
    path: howtoGuidePath("send-a-postcard-with-claude"),
    title: "Send a Christmas postcard with Claude",
    crumb: "Claude",
    metaTitle: "How to Send a Real Christmas Postcard with Claude (2026)",
    description: "Add our connector to Claude, then ask it to prepare a printed Christmas postcard. You see both sides and pay on Stripe. Works on Claude's free plan.",
    lead: `Add the ${CONNECTOR_NAME} connector to Claude once, then ask it to send a card. Claude picks a design, checks the price and the Christmas order-by date, shows you both sides and gives you a payment link. It works on Claude's free plan.`,
    body,
    faq: [
      ["Which Claude plans can add the connector?", "Free, Pro, Max, Ultra, Team and Enterprise. The Free plan allows one custom connector."],
      ["Does Claude see my payment details?", PAYMENT_ANSWER],
      ["What does the connector get from my chat?", "Only what Claude puts in a tool call: the design or photo, your message, and each recipient's name and address. The server needs no sign-in."],
      ["Can I use it on my phone?", "Yes. Add the connector on the web or in the desktop app, and it works in the Claude mobile app too."],
    ],
    sources: [SOURCES.claudeConnectors, SOURCES.claudeUnlisted, SOURCES.claudeInstallLink, SOURCES.claudeCode],
    related: [howtoGuidePath("send-a-postcard-with-chatgpt"), howtoGuidePath("connect-postcards-mcp-server"), "/agents"],
    cta: { label: "Add the connector to Claude", href: CLAUDE_PREFILL },
    updated: GUIDES_UPDATED,
  };
}

export function chatgptGuide(): Guide {
  const body = [
    "## Who can add it",
    [
      "- **Business:** admins and owners create and publish it.",
      "- **Enterprise and Edu:** admins and owners, and members with the **Create plugins with MCPs** permission.",
      "- **Pro:** OpenAI says Pro users can connect custom MCP servers with read and fetch permissions. We haven't tested Pro: browsing designs and prices should work, but preparing an order probably needs full MCP support.",
    ].join("\n"),
    "If you don't see **Add custom MCP server**, your plan or role doesn't allow it. Use [Claude](" + howtoGuidePath("send-a-postcard-with-claude") + "), which works on its free plan, or the [order form](/create).",
    "## Add the server (ChatGPT on the web)",
    [
      "- Go to **Plugins** (chatgpt.com/plugins).",
      "- Select the plus button, then **Add custom MCP server**.",
      `- Name it \`${CONNECTOR_NAME}\`.`,
      `- Under **Connection**, enter the server URL \`${MCP_URL}\`.`,
      "- For **Authentication**, choose **No authentication**.",
      "- Read the warning and select **I understand and want to continue**.",
      "- Select **Create as a plugin** and review the tools it found.",
      "- Install it from your personal plugins or your workspace.",
    ].join("\n"),
    "## Send your card",
    `Start a new conversation, type \`@\` and select **${CONNECTOR_NAME}**. Then ask, for example:`,
    ASK_EXAMPLES,
    `ChatGPT shows you designs, checks the price (${prices()}) and the order-by date, prepares previews of both sides, and gives you a payment link. You pay on Stripe's checkout page.`,
    "## Codex and the ChatGPT desktop app",
    "Codex reads its own MCP settings. In a terminal:",
    `\`\`\`\ncodex mcp add postcards --url ${MCP_URL}\n\`\`\``,
    "In the ChatGPT desktop app, the same setting is under **Settings > MCP servers > Add server**: name `postcards`, **Streamable HTTP**, the URL above, then save and restart. These settings are for Codex; ChatGPT on the web doesn't read them.",
  ].join("\n\n");

  return {
    kind: "howto",
    path: howtoGuidePath("send-a-postcard-with-chatgpt"),
    title: "Send a Christmas postcard with ChatGPT",
    crumb: "ChatGPT",
    metaTitle: "How to Send a Christmas Postcard with ChatGPT (2026)",
    description: "Add our postcard server to ChatGPT on Business, Enterprise or Edu, then ask it to prepare a printed Christmas card. You see both sides and pay on Stripe.",
    lead: "On ChatGPT Business, Enterprise and Edu you can add our postcard server to ChatGPT on the web and ask it to prepare a printed Christmas card. On other plans, use Claude or the order form.",
    body,
    faq: [
      [`Is there a ${CONNECTOR_NAME} plugin in ChatGPT's directory?`, "Not yet. Until there is, add the server by URL as above, or use Claude."],
      ["Does ChatGPT see my payment details?", PAYMENT_ANSWER],
      ["Does it work in the ChatGPT mobile app?", "Adding a custom MCP server works only in ChatGPT on the web. We haven't tested the server in the mobile app."],
    ],
    sources: [SOURCES.chatgptCustom, SOURCES.chatgptPlugins, SOURCES.codex],
    related: [howtoGuidePath("send-a-postcard-with-claude"), howtoGuidePath("connect-postcards-mcp-server"), "/agents"],
    cta: { label: "Start a card on the website", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}

const json = (lines: string[]) => `\`\`\`\n${lines.join("\n")}\n\`\`\``;

export function devToolsGuide(): Guide {
  const body = [
    "## The server",
    [
      "| Setting | Value |",
      "| --- | --- |",
      `| URL | \`${MCP_URL}\` |`,
      "| Transport | Streamable HTTP |",
      "| Authentication | None |",
      "| Name we use | `postcards` |",
    ].join("\n"),
    "Tools: `list_designs`, `upload_photo`, `quote_postcard`, `prepare_postcard`, `get_checkout_link`, `get_order_status` and `cancel_order`, plus `pay_with_mpp` while machine payments are on. Only `list_designs` and `quote_postcard` are read-only. `upload_photo` and `prepare_postcard` take an explicit `mode`; on sendchristmaspostcard.com send `\"live\"`. Nothing is charged until the order is paid, normally by a person on Stripe's checkout page. The full reference is on [the agent guide](/agents).",
    "## Claude Code",
    `\`\`\`\nclaude mcp add --transport http postcards ${MCP_URL}\n\`\`\``,
    "Add `--scope user` for all your projects. To share it with a team, put it in `.mcp.json` in the project root (`\"type\": \"http\"` is required):",
    json(["{", "  \"mcpServers\": {", "    \"postcards\": {", "      \"type\": \"http\",", `      "url": "${MCP_URL}"`, "    }", "  }", "}"]),
    "## OpenAI Codex",
    `\`\`\`\ncodex mcp add postcards --url ${MCP_URL}\n\`\`\``,
    "Or add it to `~/.codex/config.toml`:",
    `\`\`\`\n[mcp_servers.postcards]\nurl = "${MCP_URL}"\n\`\`\``,
    "## Cursor (now Grok Build)",
    "Add it to `~/.cursor/mcp.json` for all projects, or `.cursor/mcp.json` for one, then restart:",
    json(["{", "  \"mcpServers\": {", "    \"postcards\": {", `      "url": "${MCP_URL}"`, "    }", "  }", "}"]),
    "## VS Code with GitHub Copilot",
    "Add it to `~/.copilot/mcp-config.json`:",
    json(["{", "  \"mcpServers\": {", "    \"postcards\": {", "      \"type\": \"http\",", `      "url": "${MCP_URL}",`, "      \"tools\": [\"*\"]", "    }", "  }", "}"]),
    "Or run **MCP: Add Server** from the Command Palette and follow the prompts (HTTP, the URL above, server ID `postcards`). On Copilot Business and Enterprise, an admin has to turn on the **MCP servers in Copilot** policy first.",
    "## Devin Desktop (formerly Windsurf)",
    `Add it to \`~/.config/devin/mcp_config.json\` (Windows: \`%APPDATA%\\devin\\mcp_config.json\`; these files apply from version 3000.3), or, with the Devin CLI installed, run \`devin mcp add -s user postcards ${MCP_URL}\`:`,
    json(["{", "  \"mcpServers\": {", "    \"postcards\": {", `      "url": "${MCP_URL}"`, "    }", "  }", "}"]),
    "## Antigravity",
    "Add it to `~/.gemini/config/mcp_config.json`. Antigravity uses `serverUrl`, not `httpUrl`:",
    json(["{", "  \"mcpServers\": {", "    \"postcards\": {", `      "serverUrl": "${MCP_URL}"`, "    }", "  }", "}"]),
    "## Gemini CLI",
    "Gemini CLI is now for enterprise licences; on a personal Google account, use Antigravity above.",
    `\`\`\`\ngemini mcp add --transport http --scope user postcards ${MCP_URL}\n\`\`\``,
    "In `~/.gemini/settings.json`, use `httpUrl` (in Gemini CLI, `url` means SSE).",
  ].join("\n\n");

  return {
    kind: "howto",
    path: howtoGuidePath("connect-postcards-mcp-server"),
    title: "Add the postcards MCP server to your AI tool",
    crumb: "Developer tools",
    metaTitle: "Postcards MCP Server Setup: Claude Code, Codex, Cursor, VS Code",
    description: "One URL, no API key. Add the postcards MCP server to Claude Code, Codex, Cursor, VS Code, Devin Desktop, Antigravity or Gemini CLI and send real postcards.",
    lead: `One URL and no API key: ${MCP_URL} (Streamable HTTP). Here is how to add it to Claude Code, Codex, Cursor (now Grok Build), VS Code, Devin Desktop, Antigravity and Gemini CLI.`,
    body,
    faq: [
      ["Does the server need an API key or OAuth?", "No. It is a public, stateless Streamable HTTP server. Orders are tied to a private order reference returned when you prepare one."],
      ["Can my agent pay on its own?", "Normally the agent hands the person a Stripe checkout link. When machine payments are switched on, an agent with a Machine Payments Protocol credential can also pay with `pay_with_mpp` once the person has approved the total; see [the agent guide](/agents)."],
      ["Is there a REST API too?", "Yes, the same operations are under `/api/v1`, described by [OpenAPI 3.1](/openapi.json)."],
    ],
    sources: [SOURCES.claudeCode, SOURCES.codex, SOURCES.grokBuild, SOURCES.grokRename, SOURCES.vscode, SOURCES.copilotPolicy, SOURCES.devin, SOURCES.antigravity, SOURCES.geminiCli],
    related: ["/agents", "/docs/mcp", "/docs/api", howtoGuidePath("send-a-postcard-with-claude")],
    cta: { label: "Read the agent guide", href: "/agents" },
    updated: GUIDES_UPDATED,
  };
}

export const HOWTO_SLUGS = ["send-a-postcard-with-claude", "send-a-postcard-with-chatgpt", "connect-postcards-mcp-server"] as const;
