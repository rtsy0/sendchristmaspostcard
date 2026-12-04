import { headers } from "next/headers";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { STAMP_PRICES_PATH } from "@/content/guides/compare";

const guide = guideFor(STAMP_PRICES_PATH)!;

export const metadata = guideMetadata(guide);

export default async function StampPricesPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
