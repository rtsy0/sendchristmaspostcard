import { describe, expect, it } from "vitest";
import { imprintDoc, OWNER } from "@/content/legal";
import { llmsText, pageMarkdown } from "@/server/seo/content";
import { organizationJsonLd } from "@/server/seo/jsonld";

const site = "https://sendchristmaspostcard.com";

describe("Organization JSON-LD trust signals", () => {
  const org = organizationJsonLd();

  it("uses a logo Google can show (PNG, at least 112x112), not the favicon", () => {
    expect(org.logo).toBe(`${site}/icon.png`);
  });

  it("links only profiles that verifiably exist", () => {
    expect(org.sameAs).toEqual([
      "https://github.com/rtsy0/sendchristmaspostcard",
      "https://registry.modelcontextprotocol.io/v0.1/servers/com.sendchristmaspostcard%2Fpostcards/versions/latest",
      "https://glama.ai/mcp/servers/rtsy0/sendchristmaspostcard",
    ]);
  });

  it("states the organisation-wide return policy with a link to the terms", () => {
    expect(org.hasMerchantReturnPolicy).toEqual({
      "@type": "MerchantReturnPolicy",
      applicableCountry: expect.arrayContaining(["PL", "GB", "US"]),
      returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
      merchantReturnLink: `${site}/legal/terms`,
    });
  });

  it("gives a contact page and email for customer support", () => {
    expect(org.email).toBe("hello@sendchristmaspostcard.com");
    expect(org.contactPoint).toMatchObject({ url: `${site}/contact`, email: "hello@sendchristmaspostcard.com" });
  });
});

describe("operator facts in agent-readable text", () => {
  const texts = { "llms.txt": llmsText(), "llms-full.txt": llmsText(true), "index.md": pageMarkdown("/") };

  it.each(Object.entries(texts))("%s says who runs the service and links the legal pages", (_, text) => {
    expect(text).toContain("## Who runs this service");
    expect(text).toContain(OWNER.legalName);
    expect(text).toContain(`NIP ${OWNER.nip}`);
    for (const page of ["imprint", "terms", "privacy"]) expect(text).toContain(`${site}/legal/${page}`);
    expect(text).toContain("Stripe");
  });
});

describe("imprint", () => {
  it("links the public register so the tax ID can be checked", () => {
    expect(imprintDoc.body).toContain("https://www.biznes.gov.pl/pl/wyszukiwarka-firm/");
    expect(imprintDoc.body).toContain(OWNER.nip);
  });
});
