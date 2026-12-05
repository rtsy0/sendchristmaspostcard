import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { allGuides } from "@/content/guides";
import { isUnknownPage, proxy } from "@/proxy";
import { sitemapXml } from "@/server/seo/discovery";

const origin = "https://sendchristmaspostcard.com";

describe("guide pages", () => {
  it.each(["/send-christmas-postcard-to", "/send-christmas-postcard-to/germany", "/send-christmas-postcard-to/germany.md"])(
    "%s is a known page", (path) => {
      expect(isUnknownPage(path)).toBe(false);
    },
  );

  it("404s a country we have no page for", () => {
    expect(isUnknownPage("/send-christmas-postcard-to/narnia")).toBe(true);
  });

  it("serves the markdown twin at path.md", async () => {
    const response = await proxy(new NextRequest(`${origin}/send-christmas-postcard-to/germany.md`));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("link")).toBe(`<${origin}/send-christmas-postcard-to/germany>; rel="canonical"`);
    const text = await response.text();
    expect(text).toContain("# Send a Christmas postcard to Germany");
    expect(text).toContain("€3.25");
  });

  it("serves markdown to AI agents and HTML to browsers", async () => {
    const agent = await proxy(new NextRequest(`${origin}/send-christmas-postcard-to/france`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; ChatGPT-User/1.0)", Accept: "*/*" } }));
    expect(agent.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    const browser = await proxy(new NextRequest(`${origin}/send-christmas-postcard-to/france`, { headers: { Accept: "text/html" } }));
    expect(browser.headers.get("x-middleware-next")).toBe("1");
    expect(browser.headers.get("link")).toContain('</send-christmas-postcard-to/france.md>; rel="alternate"; type="text/markdown"');
  });

  it("lists every guide in the sitemap", () => {
    const sitemap = sitemapXml();
    for (const guide of allGuides()) expect(sitemap).toContain(`<loc>${origin}${guide.path}</loc>`);
  });

  it("lists each design page's picture, and the hub's pictures, as sitemap images", () => {
    const sitemap = sitemapXml();
    expect(sitemap).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(sitemap).toContain(`<loc>${origin}/christmas-postcard-designs/robin</loc><lastmod>`);
    const robin = sitemap.split("\n").find((line) => line.includes(`<loc>${origin}/christmas-postcard-designs/robin</loc>`))!;
    expect(robin).toContain(`<image:image><image:loc>${origin}/designs/robin.png</image:loc></image:image>`);
    const hub = sitemap.split("\n").find((line) => line.includes(`<loc>${origin}/christmas-postcard-designs</loc>`))!;
    expect(hub.match(/<image:image>/g)).toHaveLength(12);
  });
});
