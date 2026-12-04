import { headers } from "next/headers";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { COUNTRY_HUB_PATH } from "@/content/guides/countries";

const guide = guideFor(COUNTRY_HUB_PATH)!;

export const metadata = guideMetadata(guide);

export default async function SendAbroadPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
