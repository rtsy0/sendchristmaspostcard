import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { RIVALS, rivalGuidePath } from "@/content/guides/compare";

export const instant = false;

export function generateStaticParams() {
  return RIVALS.map(({ slug }) => ({ rival: slug }));
}

export async function generateMetadata({ params }: PageProps<"/compare/[rival]">) {
  const guide = guideFor(rivalGuidePath((await params).rival));
  return guide ? guideMetadata(guide) : {};
}

export default async function RivalPage({ params }: PageProps<"/compare/[rival]">) {
  const guide = guideFor(rivalGuidePath((await params).rival));
  if (!guide) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
