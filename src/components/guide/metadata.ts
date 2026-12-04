import type { Metadata } from "next";
import type { Guide } from "@/content/guides";
import { pageMetadata } from "@/lib/site";

/** Page metadata for a guide: its own <title> when it has one, its description and canonical path. */
export function guideMetadata(guide: Guide): Metadata {
  return pageMetadata({
    title: guide.metaTitle ?? guide.title,
    description: guide.description,
    path: guide.path,
    absoluteTitle: Boolean(guide.metaTitle),
  });
}
