import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { DEADLINE_COUNTRIES, deadlineGuidePath } from "@/content/guides/deadlines";

export const instant = false;

export function generateStaticParams() {
  return DEADLINE_COUNTRIES.map((country) => ({ country }));
}

export async function generateMetadata({ params }: PageProps<"/christmas-mailing-deadlines/[country]">) {
  const guide = guideFor(deadlineGuidePath((await params).country));
  return guide ? guideMetadata(guide) : {};
}

export default async function CountryDeadlinesPage({ params }: PageProps<"/christmas-mailing-deadlines/[country]">) {
  const guide = guideFor(deadlineGuidePath((await params).country));
  if (!guide) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
