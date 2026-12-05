/**
 * Design pages: one product page per original design, plus a hub with all of them.
 * Shopping engines and AI assistants want a page per product with its own picture, price and Product markup;
 * before these pages every design pointed at /create, which canonicalises to one URL and carries no markup.
 *
 * The proxy bundles the guides, so this file can't import the design registry (it pulls in the renderers).
 * DESIGN_FACTS repeats the registry's names and descriptions; a test keeps them identical.
 */
import { LANGS } from "@/core/constants";
import { englishLanguageName } from "@/lib/display";
import { headlineDates } from "./deadlines";
import { DESIGN_COUNT, FROM_EUR, GUIDES_UPDATED, MAX_RECIPIENTS, UK_PRICE, US_PRICE, WORLD_EUR } from "./facts";
import type { Guide, GuideImage } from "./types";

export const DESIGNS_HUB_PATH = "/christmas-postcard-designs";
export const designGuidePath = (id: string) => `${DESIGNS_HUB_PATH}/${id}`;

export type DesignFact = { id: string; name: string; description: string; tags: readonly string[] };

/** The 12 original designs, in gallery order. Must match src/designs/registry.ts (tested). */
export const DESIGN_FACTS: readonly DesignFact[] = [
  { id: "nordic-calm", name: "Nordic Calm", description: "Scandinavian minimal: a quiet row of slender spruces in pine, sage and lingonberry on frosted white, with a small brass star.", tags: ["scandinavian", "minimal", "trees", "calm", "modern"] },
  { id: "atomic-pine", name: "Atomic Pine", description: "Mid-century screen print: a stacked teal pine with off-register mustard, vermilion starbursts and bold condensed type on warm paper.", tags: ["mid-century", "retro", "screen print", "tree", "bold type"] },
  { id: "village-dusk", name: "Village at Dusk", description: "A snowy hillside village at blue hour: rose-gold horizon, lit windows, a little church and soft falling snow.", tags: ["village", "snow", "dusk", "night", "illustrated", "cosy"] },
  { id: "par-avion", name: "Par Avion", description: "An ivory airmail card with a brass star, a midnight stamp and a red-and-blue edge.", tags: ["vintage", "airmail", "navy"] },
  { id: "gilded-greeting", name: "Gilded Greeting", description: "Gold lettering and fine engraved ornament on deep green.", tags: ["typography", "gold", "evergreen"] },
  { id: "paper-layers", name: "Paper Layers", description: "A cut-paper winter landscape in dusty rose, plum and cream.", tags: ["papercut", "landscape", "rose"] },
  { id: "baubles", name: "Baubles", description: "Painted glass ornaments with engraved stars and stripes on rich cranberry.", tags: ["ornaments", "cranberry", "decorative"] },
  { id: "silent-night", name: "Silent Night", description: "A warm guiding star above midnight-blue mountain silhouettes.", tags: ["starry-night", "mountains", "navy"] },
  { id: "winter-forest", name: "Winter Forest", description: "Ink-green firs and fine flurries in a misty winter woodland.", tags: ["forest", "snow", "evergreen"] },
  { id: "window-glow", name: "Window Glow", description: "A glowing candle through an arched window, surrounded by drifting snow.", tags: ["cosy", "candle", "window"] },
  { id: "robin", name: "Little Robin", description: "A red-breasted robin perched on a snowy twig, drawn in warm ink.", tags: ["robin", "nature", "illustration"] },
  { id: "abstract-spruce", name: "Abstract Spruce", description: "Offset arcs, bold spruce shapes and a pop of apricot in a modern print.", tags: ["abstract", "modern", "geometric"] },
];

/** The photo frames, for the hub's "your own photo" section. Must match the registry's frames (tested). */
export const FRAME_NAMES = ["Evergreen Frame", "Holiday Snapshot", "String Lights Frame"] as const;

const designImage = (design: DesignFact): GuideImage => ({
  src: `/designs/${design.id}.png`,
  alt: `${design.name} Christmas postcard front: ${design.description}`,
  width: 720,
  height: 511,
});

const languages = () => {
  const names = LANGS.filter((lang) => lang !== "en").map(englishLanguageName);
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};

const priceTable = () => [
  "| Sending to | Price per card, postage included |",
  "| --- | --- |",
  `| Europe | ${FROM_EUR} |`,
  `| The UK | ${UK_PRICE} |`,
  `| The US | ${US_PRICE} |`,
  `| Everywhere else | ${WORLD_EUR} |`,
].join("\n");

export function designGuide(design: DesignFact): Guide {
  const others = DESIGN_FACTS.filter((d) => d.id !== design.id);
  const i = DESIGN_FACTS.indexOf(design);
  const neighbours = [DESIGN_FACTS[(i + 1) % DESIGN_FACTS.length], DESIGN_FACTS[(i + DESIGN_FACTS.length - 1) % DESIGN_FACTS.length]];
  const body = [
    "## The design",
    `${design.description} Style: ${design.tags.join(", ")}.`,
    `The front carries the greeting "Merry Christmas" in English, or in ${languages()}. You choose the language when you order.`,
    "## What you get",
    [
      `- **A real printed postcard:** ${design.name} on the front, your message and the address on the back.`,
      "- **A preview first:** you see both sides of every card before you pay.",
      `- **Up to ${MAX_RECIPIENTS} addresses in one order,** each card with its own message if you like.`,
      "- **Postage included:** the card is printed and handed to the post for you.",
      "- **A full refund if you cancel** before the order goes to print.",
    ].join("\n"),
    "## Price with postage",
    priceTable(),
    `Prices include VAT where it applies. See [prices and order-by dates](/pricing) for orders with cards to several countries.`,
    "## Order by",
    `For delivery before Christmas, order by ${headlineDates()} (23:59 Warsaw time). Every date and carrier is on [Christmas mailing deadlines](/christmas-mailing-deadlines).`,
    "## Other designs",
    others.map((d) => `[${d.name}](${designGuidePath(d.id)})`).join(" · "),
  ].join("\n\n");

  return {
    kind: "design",
    path: designGuidePath(design.id),
    title: `${design.name} Christmas postcard`,
    crumb: design.name,
    metaTitle: `${design.name} Christmas Postcard, Printed and Mailed from ${FROM_EUR}`,
    description: `The ${design.name} Christmas postcard, printed with your message and mailed for you: ${FROM_EUR} to Europe, ${UK_PRICE} to the UK, ${US_PRICE} to the US, postage included.`,
    lead: `${design.description} It is printed as a real postcard with your message on the back and posted for you, from ${FROM_EUR} with postage.`,
    body,
    image: designImage(design),
    product: { id: design.id, name: design.name, description: design.description, thumbnailUrl: designImage(design).src },
    related: [...neighbours.map((d) => designGuidePath(d.id)), DESIGNS_HUB_PATH, "/pricing"],
    cta: { label: "Send this design", href: `/create?design=${design.id}` },
    updated: GUIDES_UPDATED,
  };
}

export function designsHubGuide(): Guide {
  const body = [
    "## All designs",
    [
      "| Design | What's on it |",
      "| --- | --- |",
      ...DESIGN_FACTS.map((d) => `| [${d.name}](${designGuidePath(d.id)}) | ${d.description} |`),
    ].join("\n"),
    "## Your own photo",
    `Prefer a family photo? Upload it on the [order form](/create) and pick a frame: ${FRAME_NAMES.slice(0, -1).join(", ")} or ${FRAME_NAMES.at(-1)}. Photo cards cost the same.`,
    "## Greetings in 11 languages",
    `Every design can carry "Merry Christmas" in English, ${languages()}.`,
    "## Price with postage",
    priceTable(),
  ].join("\n\n");

  return {
    kind: "design",
    path: DESIGNS_HUB_PATH,
    title: "Christmas postcard designs",
    crumb: "Designs",
    metaTitle: `${DESIGN_COUNT} Original Christmas Postcard Designs, Printed and Mailed for You`,
    description: `${DESIGN_COUNT} original Christmas postcard designs, from Nordic minimal to a hand-drawn robin, printed with your message and mailed from ${FROM_EUR} with postage.`,
    lead: `${DESIGN_COUNT} original designs made for this service, plus three frames for your own photo. Each one is printed as a real postcard and mailed with your message, from ${FROM_EUR} with postage.`,
    body,
    gallery: DESIGN_FACTS.map((d) => ({ href: designGuidePath(d.id), label: d.name, image: designImage(d) })),
    related: ["/pricing", "/christmas-mailing-deadlines", "/how-to"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}
