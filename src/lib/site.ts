import type { Metadata } from "next";
import { BRAND, DEFAULT_SITE_URL } from "@/core/constants";

/** Absolute origin used for canonical URLs and Open Graph. No trailing slash. */
export const SITE_URL = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
export const CONTACT_EMAIL = "hello@sendchristmaspostcard.com";

/**
 * Full metadata for one page. Pages must set openGraph themselves because a page-level
 * `openGraph` replaces (does not merge with) the layout's.
 */
export function pageMetadata(opts: { title: string; description: string; path: string; absoluteTitle?: boolean }): Metadata {
  const { title, description, path } = opts;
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
    },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}
