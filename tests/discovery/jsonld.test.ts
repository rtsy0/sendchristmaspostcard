import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { JsonLd } from "@/components/JsonLd";
import { faqJsonLd, organizationJsonLd, productJsonLd, serviceJsonLd, websiteJsonLd } from "@/server/seo/jsonld";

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
        { "@type": "OfferShippingDetails", shippingDestination: { addressCountry: expect.arrayContaining(["US"]) } },
      ],
      hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy" },
    },
  });
  expect(payload.offers.shippingDetails[1].shippingDestination.addressCountry).not.toContain("RU");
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
