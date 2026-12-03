/**
 * Gallery data for the site. Placeholder list until the design registry (src/designs/registry.ts)
 * and its thumbnails at /designs/{id}.png are merged. To switch over:
 *   1. replace `galleryDesigns` with the registry's `kind: "design"` entries, and
 *   2. set `THUMBNAILS_READY = true` so CardPreview shows the real PNG instead of the CSS/SVG art.
 * `motif` only drives the placeholder art and can be dropped once thumbnails exist.
 */
export const THUMBNAILS_READY = false;

export type PlaceholderMotif =
  | "nordic-star"
  | "midcentury-trees"
  | "village-dusk"
  | "airmail"
  | "gold-on-green"
  | "papercut"
  | "ornaments"
  | "starry-night"
  | "winter-forest"
  | "cosy-window"
  | "robin"
  | "modern-abstract";

export type GalleryDesign = {
  id: string;
  name: string;
  description: string;
  motif: PlaceholderMotif;
};

export const galleryDesigns: GalleryDesign[] = [
  { id: "gold-on-green", name: "Gold on green", description: "A foil-style greeting on deep pine.", motif: "gold-on-green" },
  { id: "village-dusk", name: "Village at dusk", description: "Snowy rooftops and lit windows.", motif: "village-dusk" },
  { id: "robin", name: "Robin", description: "A round little robin on a winter branch.", motif: "robin" },
  { id: "nordic-star", name: "Nordic star", description: "One quiet star, Scandinavian style.", motif: "nordic-star" },
  { id: "airmail", name: "Airmail", description: "A vintage stamp and postmark.", motif: "airmail" },
  { id: "ornaments", name: "Ornaments", description: "Baubles hanging on cranberry red.", motif: "ornaments" },
  { id: "winter-forest", name: "Winter forest", description: "Tall pines in fresh snow.", motif: "winter-forest" },
  { id: "starry-night", name: "Starry night", description: "One bright star over the hills.", motif: "starry-night" },
  { id: "papercut", name: "Papercut", description: "Layered snowy hills cut from paper.", motif: "papercut" },
  { id: "midcentury-trees", name: "Mid-century trees", description: "A screen-print forest in three inks.", motif: "midcentury-trees" },
  { id: "cosy-window", name: "Cosy window", description: "Candlelight behind a frosted window.", motif: "cosy-window" },
  { id: "modern-abstract", name: "Modern abstract", description: "Circles and arcs in festive colours.", motif: "modern-abstract" },
];

export const FEATURED_DESIGN_ID = galleryDesigns[0].id;

export function designThumbnail(id: string): string | undefined {
  return THUMBNAILS_READY ? `/designs/${id}.png` : undefined;
}

export function createHref(designId: string, lang: string): string {
  return `/create?design=${encodeURIComponent(designId)}&lang=${encodeURIComponent(lang)}`;
}
