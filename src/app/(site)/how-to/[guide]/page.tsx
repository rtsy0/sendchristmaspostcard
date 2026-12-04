import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { HOWTO_SLUGS, howtoGuidePath } from "@/content/guides/howto";

export const instant = false;

export function generateStaticParams() {
  return HOWTO_SLUGS.map((guide) => ({ guide }));
}

export async function generateMetadata({ params }: PageProps<"/how-to/[guide]">) {
  const guide = guideFor(howtoGuidePath((await params).guide));
  return guide ? guideMetadata(guide) : {};
}

export default async function HowToGuidePage({ params }: PageProps<"/how-to/[guide]">) {
  const guide = guideFor(howtoGuidePath((await params).guide));
  if (!guide) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
