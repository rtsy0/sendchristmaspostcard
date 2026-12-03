/** Landing-page copy as data (shared with the .md twins). */
import { LIMITS } from "@/core/constants";
import { FROM_PRICE } from "@/lib/display";

export const hero = {
  title: "Real Christmas postcards, printed and posted for you",
  lead: `Choose a design, write your message and add up to ${LIMITS.maxRecipients} addresses. We print every card and post it anywhere in the world.`,
  price: `From ${FROM_PRICE} a card, postage included.`,
};

export const steps = [
  {
    title: "Pick the front",
    body: "One of our original designs, with the greeting in any of 11 languages. Or upload your own photo.",
  },
  {
    title: "Write the back",
    body: `Up to ${LIMITS.maxMessageChars} characters in a handwritten or classic font. You see both sides before you pay.`,
  },
  {
    title: "We print and post it",
    body: "Pay as a guest with Stripe. Your cards are printed the next working morning and go straight into the post.",
  },
];

export const agentSurfaces = [
  {
    name: "MCP server",
    path: "/mcp",
    body: "For Claude, ChatGPT, Cursor and any MCP client. Streamable HTTP, no sign-up.",
  },
  {
    name: "REST API",
    path: "/openapi.json",
    body: "JSON endpoints under /api/v1 with an OpenAPI 3.1 description and clear error codes.",
  },
  {
    name: "WebMCP",
    path: "/create",
    body: "Browser agents can call the same tools right on this site, or simply fill in the form.",
  },
  {
    name: "llms.txt",
    path: "/llms.txt",
    body: "A plain-text guide to everything here, written for language models.",
  },
];
