/**
 * The app's Moderator: deterministic blocklist always, plus OpenAI omni-moderation when
 * OPENAI_API_KEY is set. The most severe verdict wins (reject > review > allow).
 */
import type { ModerationVerdict, Moderator } from "@/server/contracts";
import { checkBlocklist } from "./blocklist";
import { createOpenAIModerator } from "./openai";

export { checkBlocklist } from "./blocklist";
export { createOpenAIModerator } from "./openai";

const RANK = { allow: 0, review: 1, reject: 2 } as const;

export function mergeVerdicts(...verdicts: ModerationVerdict[]): ModerationVerdict {
  let decision: ModerationVerdict["decision"] = "allow";
  const reasons = new Set<string>();
  for (const v of verdicts) {
    if (RANK[v.decision] > RANK[decision]) decision = v.decision;
    if (v.decision !== "allow") v.reasons.forEach((r) => reasons.add(r));
  }
  return decision === "allow" ? { decision } : { decision, reasons: [...reasons].sort() };
}

const IMAGE_UNAVAILABLE: ModerationVerdict = { decision: "review", reasons: ["image_moderation_unavailable"] };

export function createModerator(deps: { openai?: Moderator | null } = {}): Moderator {
  return {
    async checkText(texts) {
      const local = checkBlocklist(texts);
      if (!deps.openai) return local;
      try {
        return mergeVerdicts(local, await deps.openai.checkText(texts));
      } catch {
        // OpenAI outage: the blocklist is the baseline, so do not block the order on it.
        return local;
      }
    },
    async checkImage(image) {
      if (!deps.openai) return IMAGE_UNAVAILABLE;
      try {
        return await deps.openai.checkImage(image);
      } catch {
        return { decision: "review", reasons: ["image_moderation_error"] };
      }
    },
  };
}

/** Default moderator. Reads OPENAI_API_KEY at call time, so setting the key needs no code change. */
export const moderator: Moderator = {
  checkText: (texts) => current().checkText(texts),
  checkImage: (image) => current().checkImage(image),
};

function current(): Moderator {
  const apiKey = process.env.OPENAI_API_KEY;
  return createModerator({ openai: apiKey ? createOpenAIModerator({ apiKey }) : null });
}
