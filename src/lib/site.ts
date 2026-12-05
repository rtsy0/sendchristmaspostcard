import type { Metadata } from "next";
import { BRAND, DEFAULT_SITE_URL } from "@/core/constants";

/** Absolute origin used for canonical URLs and Open Graph. No trailing slash. */
export const SITE_URL = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
export const CONTACT_EMAIL = "hello@sendchristmaspostcard.com";

/**
 * Full metadata for one page. Pages must set openGraph themselves because a page-level
 * `openGraph` replaces (does not merge with) the layout's.
 */
/** Social preview (1200×630 render of the home hero). */
export const OG_IMAGE = {
  url: "/og-image.jpg",
  width: 1200,
  height: 630,
  alt: "Send Christmas Postcard: real Christmas postcards, printed and posted for you, from €3.25 a card with postage included.",
};

export function pageMetadata(opts: { title: string; description: string; path: string; absoluteTitle?: boolean; image?: { url: string; width: number; height: number; alt: string } }): Metadata {
  const { title, description, path } = opts;
  const image = opts.image ?? OG_IMAGE;
  const fullTitle = opts.absoluteTitle ? title : `${title} | ${BRAND}`;
  return {
    title: opts.absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: fullTitle,
      description,
      url: path,
      siteName: BRAND,
      type: "website",
      locale: "en_GB",
      images: [image],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}
