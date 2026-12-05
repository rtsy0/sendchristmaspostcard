/**
 * A guide is a public content page (a country page, a deadline page, a comparison, a how-to) defined once as data.
 * The HTML page and its markdown twin for agents both render from it, so they can never disagree.
 * Every price and date in a guide is computed from the shared tables (PRICES, the cutoff rules), never typed in.
 */
export type GuideSource = { label: string; url: string; checked: string };

export type GuideKind = "country" | "deadlines" | "compare" | "howto" | "story" | "design";

/** A picture on a guide page, served from /public. */
export type GuideImage = { src: string; alt: string; width: number; height: number };

export type Guide = {
  kind: GuideKind;
  /** Canonical path, e.g. "/send-christmas-postcard-to/germany". */
  path: string;
  /** The page's h1. */
  title: string;
  /** Short name for breadcrumbs ("Germany"); defaults to the title. */
  crumb?: string;
  /** The full <title>, used as is. Without it the h1 is used and the layout appends " | Send Christmas Postcard". */
  metaTitle?: string;
  /** Meta description and markdown front matter (aim for 150–160 characters). */
  description: string;
  /** One or two sentences under the h1: the answer, up front. */
  lead: string;
  /** Markdown in the Prose subset (headings, paragraphs, lists, pipe tables, bold, code, links). */
  body: string;
  faq?: readonly (readonly [question: string, answer: string])[];
  sources?: readonly GuideSource[];
  /** Paths of related guides or pages, shown as "See also". */
  related?: readonly string[];
  cta?: { label: string; href: string };
  /** Shown under the breadcrumb and used as the page's share image. */
  image?: GuideImage;
  /** A grid of linked pictures, shown after the body (the design hub). */
  gallery?: readonly { href: string; label: string; image: GuideImage }[];
  /** The design this page sells: adds Product markup whose URL is this page. */
  product?: { id: string; name: string; description: string; thumbnailUrl: string };
  /** ISO day the facts were last checked. */
  updated: string;
};
