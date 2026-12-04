import { headers } from "next/headers";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { DEADLINES_HUB_PATH } from "@/content/guides/deadlines";

const guide = guideFor(DEADLINES_HUB_PATH)!;

export const metadata = guideMetadata(guide);

export default async function DeadlinesPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
