import { headers } from "next/headers";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { COMPARE_HUB_PATH } from "@/content/guides/compare";

const guide = guideFor(COMPARE_HUB_PATH)!;

export const metadata = guideMetadata(guide);

export default async function ComparePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
