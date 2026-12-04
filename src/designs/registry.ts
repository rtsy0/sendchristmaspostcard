/** Catalogue of card fronts: 12 original designs and 3 photo frames. */
import type { DesignSummary } from "@/core/schemas";
import type { Design } from "./kit";
import { nordicCalm } from "./art/nordic-calm";
import { atomicPine } from "./art/atomic-pine";
import { villageDusk } from "./art/village-dusk";
import { parAvion } from "./art/par-avion";
import { gildedGreeting } from "./art/gilded-greeting";
import { paperLayers } from "./art/paper-layers";
import { baubles } from "./art/baubles";
import { silentNight } from "./art/silent-night";
import { winterForest } from "./art/winter-forest";
import { windowGlow } from "./art/window-glow";
import { robin } from "./art/robin";
import { abstractSpruce } from "./art/abstract-spruce";
import { frameEvergreen } from "./art/frame-evergreen";
import { frameSnapshot } from "./art/frame-snapshot";
import { frameLights } from "./art/frame-lights";

export type { Design } from "./kit";

export const designs: Design[] = [
  nordicCalm,
  atomicPine,
  villageDusk,
  parAvion,
  gildedGreeting,
  paperLayers,
  baubles,
  silentNight,
  winterForest,
  windowGlow,
  robin,
  abstractSpruce,
  frameEvergreen,
  frameSnapshot,
  frameLights,
];

const byId = new Map(designs.map((d) => [d.id, d]));

export function getDesign(id: string): Design | undefined {
  return byId.get(id);
}

export function designSummaries(siteUrl: string): DesignSummary[] {
  const base = siteUrl.replace(/\/+$/, "");
  return designs.map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description,
    tags: d.tags,
    hasGreeting: d.hasGreeting,
    kind: d.kind,
    thumbnailUrl: `${base}/designs/${d.id}.png`,
  }));
}
