import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { JsonLd } from "@/components/JsonLd";
import { faqJsonLd, itemListJsonLd, organizationJsonLd, productJsonLd, serviceJsonLd, websiteJsonLd } from "@/server/seo/jsonld";

const product = productJsonLd({
  id: "winter-forest",
  name: "Winter Forest",
  description: "A snowy winter design.",
  thumbnailUrl: "https://sendchristmaspostcard.com/designs/winter-forest.png",
});

it("serializes a design as a Product with accurate Offer and shipping data", () => {
  const script = renderToStaticMarkup(createElement(JsonLd, { data: product }));
  const payload = JSON.parse(script.match(/>([\s\S]*)<\/script>/)![1]);
  expect(payload).toMatchObject({
    "@context": "https://schema.org",
    "@type": "Product",
    name: "Winter Forest",
    offers: {
      "@type": "Offer",
      price: "3.25",
      priceCurrency: "EUR",
      shippingDetails: [
        { "@type": "OfferShippingDetails", shippingDestination: { addressCountry: expect.arrayContaining(["NL"]) } },
        { "@type": "OfferShippingDetails", shippingDestination: { addressCountry: expect.arrayContaining(["CA"]) } },
      ],
      hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy" },
    },
  });
  expect(payload.offers.shippingDetails[1].shippingDestination.addressCountry).not.toContain("RU");
});

it("makes no euro price claim for the UK or the US, which a single-country order pays in pounds or dollars", () => {
  const countries = product.offers.shippingDetails.flatMap((detail) => detail.shippingDestination.addressCountry);
  expect(countries).toEqual(expect.arrayContaining(["DE", "NL", "PL", "CA", "AU"]));
  expect(countries).not.toContain("GB");
  expect(countries).not.toContain("US");
});

it("names the countries the return policy applies to, within Google's limit of 50", () => {
  for (const policy of [product.offers.hasMerchantReturnPolicy, organizationJsonLd().hasMerchantReturnPolicy]) {
    expect(policy.applicableCountry.length).toBeGreaterThan(30);
    expect(policy.applicableCountry.length).toBeLessThanOrEqual(50);
    expect(policy.applicableCountry).toEqual(expect.arrayContaining(["PL", "DE", "GB", "US", "NL", "FR"]));
    expect(new Set(policy.applicableCountry).size).toBe(policy.applicableCountry.length);
  }
});

it("lists designs as an ItemList of their own pages", () => {
  const list = itemListJsonLd("/", [{ name: "Little Robin", path: "/christmas-postcard-designs/robin" }]);
  expect(list).toEqual({
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": "https://sendchristmaspostcard.com/#designs",
    itemListElement: [{ "@type": "ListItem", position: 1, name: "Little Robin", url: "https://sendchristmaspostcard.com/christmas-postcard-designs/robin" }],
  });
});

it("escapes JSON-LD script terminators while preserving the original value", () => {
  const answer = "</script><script>alert(1)</script>";
  const script = renderToStaticMarkup(createElement(JsonLd, { data: faqJsonLd([{ question: "Test?", answer }]) }));
  expect(script.match(/<script/g)).toHaveLength(1);
  expect(JSON.parse(script.match(/>([\s\S]*)<\/script>/)![1]).mainEntity[0].acceptedAnswer.text).toBe(answer);
});

it("builds organization, website, and service entities for the brand", () => {
  expect(organizationJsonLd()).toMatchObject({
    "@type": "Organization",
    contactPoint: { email: "hello@sendchristmaspostcard.com" },
    sameAs: expect.arrayContaining(["https://github.com/rtsy0/sendchristmaspostcard"]),
  });
  expect(websiteJsonLd()).toMatchObject({ "@type": "WebSite", name: "Send Christmas Postcard" });
  expect(serviceJsonLd()).toMatchObject({
    "@type": "Service",
    areaServed: expect.arrayContaining([expect.objectContaining({ name: "United States" })]),
  });
});
