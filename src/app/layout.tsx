import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Gloock } from "next/font/google";
import { headers } from "next/headers";
import { JsonLd } from "@/components/JsonLd";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { LangSchema } from "@/core/schemas";
import { BRAND } from "@/core/constants";
import { FROM_PRICE } from "@/lib/display";
import { OG_IMAGE, SITE_URL } from "@/lib/site";
import { organizationJsonLd, websiteJsonLd } from "@/server/seo/jsonld";
import "./globals.css";

const gloock = Gloock({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-gloock",
  display: "swap",
});

const familjen = Familjen_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-familjen",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: BRAND, template: `%s | ${BRAND}` },
  description: `Real Christmas postcards, printed and posted worldwide from ${FROM_PRICE}, postage included. Order on the web, by API or through your AI agent.`,
  applicationName: BRAND,
  openGraph: { siteName: BRAND, type: "website", locale: "en_GB", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", images: [OG_IMAGE] },
};

export const viewport: Viewport = {
  themeColor: "#123b2f",
  colorScheme: "light",
};

// Request-time rendering gives Next's inline scripts the nonce sent by the proxy.
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const request = await headers();
  const nonce = request.get("x-nonce") ?? undefined;
  const language = LangSchema.safeParse(request.get("x-site-lang"));
  return (
    <html lang={language.success ? language.data : "en"} className={`${gloock.variable} ${familjen.variable}`}>
      <body>
        <JsonLd data={organizationJsonLd()} nonce={nonce} />
        <JsonLd data={websiteJsonLd()} nonce={nonce} />
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
