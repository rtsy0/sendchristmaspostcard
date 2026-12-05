/**
 * Design pages: one product page per original design, plus a hub with all of them.
 * Shopping engines and AI assistants want a page per product with its own picture, price and Product markup;
 * before these pages every design pointed at /create, which canonicalises to one URL and carries no markup.
 *
 * The proxy bundles the guides, so this file can't import the design registry (it pulls in the renderers).
 * DESIGN_FACTS repeats the registry's names and descriptions; a test keeps them identical.
 */
import { GREETINGS, LANGS } from "@/core/constants";
import { englishLanguageName } from "@/lib/display";
import { headlineDates } from "./deadlines";
import { DESIGN_COUNT, FROM_EUR, GUIDES_UPDATED, MAX_RECIPIENTS, UK_PRICE, US_PRICE, WORLD_EUR } from "./facts";
import type { Guide, GuideImage } from "./types";

export const DESIGNS_HUB_PATH = "/christmas-postcard-designs";
export const designGuidePath = (id: string) => `${DESIGNS_HUB_PATH}/${id}`;

/**
 * `greeting` is the form the design prints (GREETINGS short or long; a test reads the design's art file).
 * `layout` describes the landscape front shown on the page, so each design page says something of its own.
 */
export type DesignFact = {
  id: string; name: string; description: string; tags: readonly string[];
  greeting: "short" | "long"; layout: string;
};

/** The 12 original designs, in gallery order. Must match src/designs/registry.ts (tested). */
export const DESIGN_FACTS: readonly DesignFact[] = [
  { id: "nordic-calm", name: "Nordic Calm", description: "Scandinavian minimal: a quiet row of slender spruces in pine, sage and lingonberry on frosted white, with a small brass star.", tags: ["scandinavian", "minimal", "trees", "calm", "modern"],
    greeting: "short", layout: "Six slim spruces stand in a row on a white ground line, one of them lingonberry red, with the greeting in a quiet serif above them." },
  { id: "atomic-pine", name: "Atomic Pine", description: "Mid-century screen print: a stacked teal pine with off-register mustard, vermilion starbursts and bold condensed type on warm paper.", tags: ["mid-century", "retro", "screen print", "tree", "bold type"],
    greeting: "long", layout: "The pine fills the left half and the greeting stands in bold condensed capitals on the right, with small starbursts in the corners." },
  { id: "village-dusk", name: "Village at Dusk", description: "A snowy hillside village at blue hour: rose-gold horizon, lit windows, a little church and soft falling snow.", tags: ["village", "snow", "dusk", "night", "illustrated", "cosy"],
    greeting: "short", layout: "The greeting is written in italic across a starry blue sky, above a row of snow-roofed houses with lit windows and a church tower." },
  { id: "par-avion", name: "Par Avion", description: "An ivory airmail card with a brass star, a midnight stamp and a red-and-blue edge.", tags: ["vintage", "airmail", "navy"],
    greeting: "long", layout: "The greeting sits on the left of the ivory card, beside a navy stamp with a brass star and a wavy postmark, inside a red-and-blue airmail border." },
  { id: "gilded-greeting", name: "Gilded Greeting", description: "Gold lettering and fine engraved ornament on deep green.", tags: ["typography", "gold", "evergreen"],
    greeting: "long", layout: "The greeting is set in gold italic in the middle, under a single star and inside a fine gold frame with corner flourishes." },
  { id: "paper-layers", name: "Paper Layers", description: "A cut-paper winter landscape in dusty rose, plum and cream.", tags: ["papercut", "landscape", "rose"],
    greeting: "long", layout: "The greeting runs across the top in plum, above layered paper hills and a pale moon, with tiny bare trees along the bottom edge." },
  { id: "baubles", name: "Baubles", description: "Painted glass ornaments with engraved stars and stripes on rich cranberry.", tags: ["ornaments", "cranberry", "decorative"],
    greeting: "long", layout: "Three baubles in gold, pink and sage hang from the top edge, and the greeting runs underneath in cream lettering." },
  { id: "silent-night", name: "Silent Night", description: "A warm guiding star above midnight-blue mountain silhouettes.", tags: ["starry-night", "mountains", "navy"],
    greeting: "long", layout: "A glowing four-pointed star shines over a starry sky, with the greeting in cream across the dark blue hills below it." },
  { id: "winter-forest", name: "Winter Forest", description: "Ink-green firs and fine flurries in a misty winter woodland.", tags: ["forest", "snow", "evergreen"],
    greeting: "long", layout: "The greeting sits at the top in deep green, over a pale sky and an apricot sun, with rows of firs filling the bottom." },
  { id: "window-glow", name: "Window Glow", description: "A glowing candle through an arched window, surrounded by drifting snow.", tags: ["cosy", "candle", "window"],
    greeting: "long", layout: "An arched window with a lit candle sits on the left of a deep plum wall, and the greeting is set in warm cream italic on the right." },
  { id: "robin", name: "Little Robin", description: "A red-breasted robin perched on a snowy twig, drawn in warm ink.", tags: ["robin", "nature", "illustration"],
    greeting: "long", layout: "The greeting is set in brown italic on the left; on the right the robin sits inside a pale circle, beside a sprig of red berries." },
  { id: "abstract-spruce", name: "Abstract Spruce", description: "Offset arcs, bold spruce shapes and a pop of apricot in a modern print.", tags: ["abstract", "modern", "geometric"],
    greeting: "long", layout: "The greeting is set in bold condensed green type on the left, beside a spruce triangle, a coral sun, a blue half-circle and a gold star." },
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
    design.layout,
    `In English the greeting reads "${GREETINGS.en[design.greeting]}". You can have it in ${languages()} instead: you choose the language when you order. The picture shows the landscape front; you can pick portrait on the order form. Style: ${design.tags.join(", ")}.`,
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
    `For delivery before Christmas, order by ${headlineDates()} (23:59 CET). Every date and carrier is on [Christmas mailing deadlines](/christmas-mailing-deadlines).`,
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
    `Prefer a family photo? Upload it on the [order form](/create) and add a frame if you like: ${FRAME_NAMES.slice(0, -1).join(", ")} or ${FRAME_NAMES.at(-1)}. Photo cards cost the same.`,
    `## Greetings in ${LANGS.length} languages`,
    `Every design prints a Christmas greeting, "${GREETINGS.en.short}" or "${GREETINGS.en.long}" depending on the design, in English, ${languages()}. You choose the language when you order.`,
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
    lead: `${DESIGN_COUNT} original designs made for this service, plus ${FRAME_NAMES.length} frames for your own photo. Each one is printed as a real postcard and mailed with your message, from ${FROM_EUR} with postage.`,
    body,
    gallery: DESIGN_FACTS.map((d) => ({ href: designGuidePath(d.id), label: d.name, image: designImage(d) })),
    related: ["/pricing", "/christmas-mailing-deadlines", "/how-to"],
    cta: { label: "Start a card", href: "/create" },
    updated: GUIDES_UPDATED,
  };
}
