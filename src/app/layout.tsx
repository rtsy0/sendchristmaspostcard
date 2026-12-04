import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Gloock } from "next/font/google";
import { BRAND } from "@/core/constants";
import { FROM_PRICE } from "@/lib/display";
import { SITE_URL } from "@/lib/site";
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
  openGraph: { siteName: BRAND, type: "website", locale: "en_GB" },
};

export const viewport: Viewport = {
  themeColor: "#123b2f",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${gloock.variable} ${familjen.variable}`}>
      <body>{children}</body>
    </html>
  );
}
