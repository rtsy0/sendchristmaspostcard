import { BLOCKED_COUNTRIES, PRICES, ZONES, type Zone } from "@/core/constants";
import { COUNTRY_NAMES, zoneFor } from "@/core/countries";
import { orderCurrency } from "@/core/currency";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import type { DesignSummary } from "@/core/schemas";
import { guideCrumbs, type Guide } from "@/content/guides";
import { OWNER } from "@/content/legal";
import type { FaqEntry } from "./content";
import { CONTACT_EMAIL, DESCRIPTION, PROFILE_URLS, SITE_NAME, publicUrl } from "./site";

const context = "https://schema.org";
const organizationId = publicUrl("/#organization");
const websiteId = publicUrl("/#website");
const blocked = new Set<string>(BLOCKED_COUNTRIES);
const destinations = Object.keys(COUNTRY_NAMES).filter((code) => !blocked.has(code));

type SeoDesign = Pick<DesignSummary, "id" | "name" | "description" | "thumbnailUrl"> & { url?: string };

/** Google accepts up to 50 countries per return policy: the EU and our other main destinations. */
const RETURN_POLICY_COUNTRIES = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE", "GB", "US", "CH", "NO", "IS", "CA", "AU", "NZ", "JP", "SG", "KR", "IL", "MX",
  "BR", "ZA", "HK", "AE", "IN",
].filter((code) => destinations.includes(code));

/** Personalised postcards are exempt from the EU withdrawal right; refunds follow the terms (section 5). */
const returnPolicy = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: RETURN_POLICY_COUNTRIES,
  returnPolicyCategory: `${context}/MerchantReturnNotPermitted`,
  merchantReturnLink: publicUrl("/legal/terms"),
};

/** Google requires a logo of at least 112×112 px in an image format it indexes, so this is the 512 px PNG icon. */
export function organizationJsonLd(logoUrl = "/icon.png") {
  return {
    "@context": context,
    "@type": "Organization",
    "@id": organizationId,
    name: SITE_NAME,
    url: publicUrl("/"),
    logo: publicUrl(logoUrl),
    description: DESCRIPTION,
    sameAs: [...PROFILE_URLS],
    legalName: OWNER.legalName,
    taxID: OWNER.nip,
    email: CONTACT_EMAIL,
    address: { "@type": "PostalAddress", addressCountry: OWNER.country },
    contactPoint: {
      "@type": "ContactPoint",
      email: CONTACT_EMAIL,
      url: publicUrl("/contact"),
      contactType: "customer support",
    },
    hasMerchantReturnPolicy: returnPolicy,
  };
}

export function websiteJsonLd() {
  return {
    "@context": context,
    "@type": "WebSite",
    "@id": websiteId,
    name: SITE_NAME,
    url: publicUrl("/"),
    description: DESCRIPTION,
    publisher: { "@id": organizationId },
  };
}

export function serviceJsonLd() {
  return {
    "@context": context,
    "@type": "Service",
    "@id": publicUrl("/#service"),
    name: SITE_NAME,
    description: DESCRIPTION,
    serviceType: "Christmas postcard printing and mailing",
    url: publicUrl("/"),
    provider: { "@id": organizationId },
    areaServed: destinations.map((country) => ({
      "@type": "Country",
      identifier: country,
      name: COUNTRY_NAMES[country],
    })),
  };
}

export function faqJsonLd(entries: readonly FaqEntry[], path = "/faq") {
  return {
    "@context": context,
    "@type": "FAQPage",
    "@id": publicUrl(`${path}#faq`),
    mainEntity: entries.map(({ question, answer }) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}

function euros(minor: number) {
  return (minor / 100).toFixed(2);
}

/**
 * The offer is in euros, so it lists only destinations a one-card order pays in euros: a card to the UK alone is
 * charged in pounds and one to the US alone in dollars, and a euro price for them would not match checkout.
 */
const euroDestinations = destinations.filter((country) => orderCurrency([country]) === "EUR");

function shippingDetails(zone: Zone) {
  const countries = euroDestinations.filter((country) => zoneFor(country) === zone);
  // Each destination's estimate from the supplier that prints it (US → Lob, GB → Stannp, else print.one).
  const deliveryDays = countries.flatMap((country) => cutoffFor(country, plannedProvider(country)).deliveryDays);
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: { "@type": "DefinedRegion", addressCountry: countries },
    shippingRate: {
      "@type": "MonetaryAmount",
      value: euros(PRICES.EUR[zone] - PRICES.EUR.europe),
      currency: "EUR",
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      transitTime: {
        "@type": "QuantitativeValue",
        minValue: Math.min(...deliveryDays),
        maxValue: Math.max(...deliveryDays),
        unitCode: "DAY",
      },
    },
  };
}

const shipping = ZONES.map(shippingDetails);

/**
 * A design as a Product. `url` is its design page; Merchant Center wants the offer to point at that product page
 * rather than the order form (a "gateway where customers begin the customization"), so the offer links there too.
 */
export function productJsonLd(design: SeoDesign) {
  const url = publicUrl(design.url ?? `/create?${new URLSearchParams({ design: design.id })}`);
  return {
    "@context": context,
    "@type": "Product",
    "@id": `${url}#product`,
    sku: design.id,
    name: design.name,
    description: design.description,
    image: publicUrl(design.thumbnailUrl),
    url,
    brand: { "@type": "Brand", name: SITE_NAME },
    offers: {
      "@type": "Offer",
      url,
      price: euros(PRICES.EUR.europe),
      priceCurrency: "EUR",
      availability: `${context}/InStock`,
      itemCondition: `${context}/NewCondition`,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: euros(PRICES.EUR.europe),
        priceCurrency: "EUR",
        valueAddedTaxIncluded: true,
      },
      seller: { "@id": organizationId },
      shippingDetails: shipping,
      hasMerchantReturnPolicy: returnPolicy,
    },
  };
}

/** Links to pages that each describe one item (the design pages), in display order. */
export function itemListJsonLd(path: string, items: readonly { name: string; path: string }[]) {
  return {
    "@context": context,
    "@type": "ItemList",
    "@id": `${publicUrl(path)}#designs`,
    itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, url: publicUrl(item.path) })),
  };
}

/** Markdown links and emphasis to plain text, for JSON-LD answers. */
function plainText(markdown: string) {
  return markdown.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
}

/** A guide page: the page itself with its dates, its breadcrumb trail and, when it has one, its FAQ. */
export function guideJsonLd(guide: {
  path: string; title: string; description: string; updated: string;
  faq?: readonly (readonly [string, string])[];
  crumbs: readonly { name: string; path: string }[];
  /** `@id` of what the page is about: a design page's Product, the hub's list of designs. */
  mainEntity?: string;
}) {
  const url = publicUrl(guide.path);
  const graph: object[] = [
    {
      "@type": "WebPage",
      "@id": `${url}#page`,
      url,
      name: guide.title,
      description: guide.description,
      dateModified: guide.updated,
      inLanguage: "en",
      isPartOf: { "@id": websiteId },
      publisher: { "@id": organizationId },
      ...(guide.mainEntity && { mainEntity: { "@id": guide.mainEntity } }),
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumbs`,
      itemListElement: guide.crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: publicUrl(crumb.path) })),
    },
  ];
  if (guide.faq?.length) {
    const faq: Record<string, unknown> = faqJsonLd(guide.faq.map(([question, answer]) => ({ question, answer: plainText(answer) })), guide.path);
    delete faq["@context"];
    graph.push(faq);
  }
  return { "@context": context, "@graph": graph };
}

/** Every JSON-LD block a guide page carries: the page itself, plus its Product or its list of designs. */
export function guidePageJsonLd(guide: Guide): object[] {
  const product = guide.product && productJsonLd({ ...guide.product, url: guide.path });
  const list = guide.gallery?.length
    ? itemListJsonLd(guide.path, guide.gallery.map((item) => ({ name: item.label, path: item.href })))
    : undefined;
  const about = product ?? list;
  const page = guideJsonLd({ ...guide, crumbs: guideCrumbs(guide), mainEntity: about?.["@id"] });
  return about ? [page, about] : [page];
}
