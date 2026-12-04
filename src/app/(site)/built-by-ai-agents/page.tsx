import { headers } from "next/headers";
import { GuidePage } from "@/components/guide/GuidePage";
import { guideMetadata } from "@/components/guide/metadata";
import { guideFor } from "@/content/guides";
import { STORY_PATH } from "@/content/guides/story";

const guide = guideFor(STORY_PATH)!;

export const metadata = guideMetadata(guide);

export default async function StoryPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <GuidePage guide={guide} nonce={nonce} />;
}
