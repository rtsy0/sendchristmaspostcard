import type { Lang } from "@/core/constants";
import type { DesignSummary } from "@/core/schemas";

export type GalleryDesign = Pick<DesignSummary, "id" | "name" | "description">;

export const FEATURED_DESIGN_ID = "gilded-greeting";

export function designThumbnail(id: string, lang: Lang = "en"): string {
  return lang === "en" ? `/designs/${id}.png` : `/designs/${id}/${lang}.png`;
}

export function createHref(designId: string, lang: string): string {
  return `/create?design=${encodeURIComponent(designId)}&lang=${encodeURIComponent(lang)}`;
}
