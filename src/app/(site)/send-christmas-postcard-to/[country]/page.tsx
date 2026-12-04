import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { COUNTRY_PAGES, countryGuidePath } from "@/content/guides/countries";

export const instant = false;

export function generateStaticParams() {
  return COUNTRY_PAGES.map(({ slug }) => ({ country: slug }));
}

export async function generateMetadata({ params }: PageProps<"/send-christmas-postcard-to/[country]">) {
  const guide = guideFor(countryGuidePath((await params).country));
  return guide ? guideMetadata(guide) : {};
}

export default async function CountryPage({ params }: PageProps<"/send-christmas-postcard-to/[country]">) {
  const guide = guideFor(countryGuidePath((await params).country));
  if (!guide) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
