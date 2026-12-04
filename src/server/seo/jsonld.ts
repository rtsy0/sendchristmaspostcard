import { BLOCKED_COUNTRIES, PRICES, ZONES, type Zone } from "@/core/constants";
import { COUNTRY_NAMES, zoneFor } from "@/core/countries";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import type { DesignSummary } from "@/core/schemas";
import { OWNER } from "@/content/legal";
import type { FaqEntry } from "./content";
import { CONTACT_EMAIL, DESCRIPTION, PROFILE_URLS, SITE_NAME, publicUrl } from "./site";

const context = "https://schema.org";
const organizationId = publicUrl("/#organization");
const websiteId = publicUrl("/#website");
const blocked = new Set<string>(BLOCKED_COUNTRIES);
const destinations = Object.keys(COUNTRY_NAMES).filter((code) => !blocked.has(code));

type SeoDesign = Pick<DesignSummary, "id" | "name" | "description" | "thumbnailUrl"> & { url?: string };

/** Personalised postcards are exempt from the EU withdrawal right; refunds follow the terms (section 5). */
const returnPolicy = {
  "@type": "MerchantReturnPolicy",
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

function shippingDetails(zone: Zone) {
  const countries = destinations.filter((country) => zoneFor(country) === zone);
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

export function productJsonLd(design: SeoDesign) {
  const checkout = publicUrl(`/create?${new URLSearchParams({ design: design.id })}`);
  const url = design.url ? publicUrl(design.url) : checkout;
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
      url: checkout,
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
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        returnPolicyCategory: `${context}/MerchantReturnNotPermitted`,
        merchantReturnLink: publicUrl("/legal/terms"),
      },
    },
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
