import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { DESIGN_FACTS, designGuidePath } from "@/content/guides/designs";

export const instant = false;

export function generateStaticParams() {
  return DESIGN_FACTS.map(({ id }) => ({ design: id }));
}

export async function generateMetadata({ params }: PageProps<"/christmas-postcard-designs/[design]">) {
  const guide = guideFor(designGuidePath((await params).design));
  return guide ? guideMetadata(guide) : {};
}

export default async function DesignPage({ params }: PageProps<"/christmas-postcard-designs/[design]">) {
  const guide = guideFor(designGuidePath((await params).design));
  if (!guide) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
