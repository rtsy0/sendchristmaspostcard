/**
 * The build story: how AI coding agents built this service, told with facts from the public Git history.
 * Every number and time here was checked against origin/main at c9ab4dd (our research notes, kept outside the
 * repo, have the git commands that reproduce each one). They describe that snapshot, so they are written in,
 * not computed; the page says which commit they come from.
 *
 * Careful with claims: commit times show when code landed, not when it was deployed, and the first live charge
 * isn't in Git. Trailers record credit, not authorship. Say nothing about who planned, reviewed or decided
 * that the facts don't show. Never say "first" or "only".
 */
import { OWNER } from "@/content/legal";
import { REPOSITORY_URL } from "@/server/seo/site";
import { ourOffer } from "./compare";
import { HOWTO_HUB_PATH } from "./howto";
import type { Guide } from "./types";

export const STORY_PATH = "/built-by-ai-agents";

const SNAPSHOT = "c9ab4dd";
/** Link labels render as plain text, so no backticks. */
const commit = (sha: string) => `[${sha}](${REPOSITORY_URL}/commit/${sha})`;

/** [CET time, hours after the first commit, what landed, commit] */
const TIMELINE: readonly (readonly [string, string, string, string])[] = [
  ["3 Dec, 23:38", "0", "First commit: a Next.js app with the shared domain contracts", "06ae554"],
  ["3 Dec, 23:49", "0.2", "Routing written down: US cards to Lob, UK cards to Stannp, everything else to print.one", "16dbe63"],
  ["4 Dec, 01:40", "2.0", "Lob and Stannp printer adapters", "ff8f141"],
  ["4 Dec, 02:10", "2.5", "Orders, the fulfilment sweep and Stripe Checkout, switched off until live keys exist", "22027e5"],
  ["4 Dec, 02:17", "2.7", "REST API v1 with an OpenAPI description", "6c357b3"],
  ["4 Dec, 02:26", "2.8", "MCP server, WebMCP tools and a postcard preview app inside the chat", "49be689"],
  ["4 Dec, 02:53", "3.2", "Ten localized landing pages", "6497e9b"],
  ["4 Dec, 05:27", "5.8", "Server manifest for the official MCP Registry", "38866ce"],
  ["4 Dec, 06:57", "7.3", "Live checkout refuses to run without Stripe Tax", "c69dc92"],
  ["4 Dec, 18:07", "18.5", "Website code switched to live Stripe Checkout", "350d2ef"],
  ["4 Dec, 20:20", "20.7", "Production accepts only live orders on every surface: REST, MCP, WebMCP and uploads", "3f16113"],
  ["4 Dec, 22:35", "23.0", "Machine Payments Protocol: an agent can pay with a Stripe shared payment token, and a second charge is refused while one is pending", "2f8237c"],
];

const TRAILERS: readonly (readonly [string, number])[] = [
  ["Claude Opus 5.5", 107],
  ["Codex (four spellings of the trailer)", 46],
  ["Claude Sonnet 5.5", 10],
];

export function storyGuide(): Guide {
  const body = [
    "## The first day, commit by commit",
    "Times are Central European Time, from each commit's timestamp. A commit shows when code landed, not when it was deployed.",
    [
      "| When | Hours in | What landed | Commit |",
      "| --- | ---: | --- | --- |",
      ...TIMELINE.map(([when, hours, what, sha]) => `| ${when} | ${hours} | ${what} | ${commit(sha)} |`),
    ].join("\n"),
    "## Who the commits credit",
    `In its first 24.4 hours the repository got 165 commits (23 of them merges). 162 carry a \`Co-Authored-By\` trailer for an AI agent; 3 don't, and one credits two agents. Trailers record credit, not keystrokes:`,
    [
      "| Agent | Commits credited |",
      "| --- | ---: |",
      ...TRAILERS.map(([who, n]) => `| ${who} | ${n} |`),
    ].join("\n"),
    `Git lists ${OWNER.legalName}'s account as the author of all 165 commits; the trailers are how the agents are credited. ${OWNER.legalName} runs the business; the [imprint](/legal/imprint) has the details.`,
    "## What they built",
    [
      "- **One order system, four ways in:** the website, a REST API with 12 operations, an MCP server with 8 tools and 7 WebMCP tools in the page, counting the machine-payment ones. Prices, dates and errors are the same everywhere.",
      "- **Three printers:** Lob in the US, Stannp in the UK and print.one in the Netherlands for everywhere else, so cards to the US and the UK travel in the local post.",
      "- **12 original Christmas designs and 3 photo frames,** with greetings in 11 languages.",
      "- **Two ways to pay:** Stripe Checkout for people, and the Machine Payments Protocol for agents that hold a payment credential.",
      "- **8,104 lines of tests** in 66 files.",
    ].join("\n"),
    "## Five things that went wrong",
    [
      `- **An end-to-end agent run caught an MCP bug.** Delivery estimates were a two-item range, and the MCP SDK's client read the generated schema as allowing no items at all. The fix switched to a plain two-item array and added a regression test with the SDK's own validator. ${commit("ca6cdf6")}`,
      `- **Germany's postal overlay covered the message.** print.one uses a wider address panel for German addresses, so the renderer got a destination-specific back. The preview you approve and the print file share that layout. ${commit("84460b1")}`,
      `- **A print request can succeed while its answer goes missing.** The printer adapters now track every dispatch and can look up an uncertain one before trying again. ${commit("2183374")}`,
      `- **A moderation rule was too literal.** In Portuguese, "te mato" can be affectionate or playful. The fix changed how the rule matches it. ${commit("aa2f962")}`,
      `- **A discovery proxy spoke for us, out of date.** An agent-discovery integration served old copies of our agent docs and relayed our MCP endpoint under a different name with extra tools. The app took back its own pages, discovery files and MCP endpoint. ${commit("219c0f3")}`,
    ].join("\n"),
    "## Check it yourself",
    `The code is public at [github.com/rtsy0/sendchristmaspostcard](${REPOSITORY_URL}). The numbers on this page describe commit ${commit(SNAPSHOT)}, the tip of the main branch at 00:03 CET on 5 December 2026. \`git log\` shows every commit's time and trailers, and \`git rev-list --count\` gives the counts.`,
    "## Send one",
    `The postcards are real: printed on card and posted, ${ourOffer("europe").price} to Europe, ${ourOffer("uk").price} to the UK and ${ourOffer("us").price} to the US, postage included. You can order on the website, or [ask your AI assistant](${HOWTO_HUB_PATH}) to do it.`,
  ].join("\n\n");

  return {
    kind: "story",
    path: STORY_PATH,
    title: "How AI agents built Send Christmas Postcard: the public Git record",
    crumb: "Built by AI agents",
    metaTitle: "How AI Coding Agents Built Send Christmas Postcard: The Git Record",
    description: "AI coding agents built Send Christmas Postcard: 18.5 hours from the first commit to live Stripe Checkout code. The timeline, the agents credited, what broke.",
    lead: `Send Christmas Postcard prints and posts real Christmas cards, and AI agents can order them. AI coding agents also built it: 18.5 hours passed from the first commit to the commit that pointed the website at live Stripe Checkout, and 23 to the one that added agent payments. ${OWNER.legalName} runs it. Here is the public record.`,
    body,
    faq: [
      ["Did a person write any of the code?", "3 of the first 165 commits carry no AI co-author trailer. The rest credit Claude or Codex agents. A trailer records credit, so read the commits for the detail."],
      ["Is it a real business?", `Yes. It is run by ${OWNER.legalName}, registered in Poland, takes payment through Stripe, and prints with Lob, Stannp and print.one. The [imprint](/legal/imprint) has the details.`],
      ["Can an AI agent order a card?", "Yes, that is what it was built for: through the MCP server, the REST API or WebMCP. The person approves the total and pays; see [Send Christmas Postcard for agents](/agents)."],
    ],
    related: [HOWTO_HUB_PATH, "/agents", "/compare"],
    cta: { label: "Send a card", href: "/create" },
    updated: "2026-12-04",
  };
}
