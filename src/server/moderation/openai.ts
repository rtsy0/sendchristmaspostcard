/**
 * OpenAI `omni-moderation-latest` (free) for text and images.
 * checkText THROWS on transport/API failure so the caller can fall back to the blocklist.
 * checkImage never throws: failure → review ("image_moderation_error"), never allow.
 */
import { externalTimeout } from "@/server/http/deadline";
import sharp from "sharp";
import { z } from "zod";
import type { ModerationVerdict, Moderator } from "@/server/contracts";

const ENDPOINT = "https://api.openai.com/v1/moderations";
const MODEL = "omni-moderation-latest";
const TIMEOUT_MS = 8_000;
const MAX_TEXT_CHARS = 4_000;

/** Flagged in any of these → reject. Any other flagged category → review. */
const REJECT = new Set([
  "harassment/threatening",
  "hate",
  "hate/threatening",
  "sexual/minors",
  "self-harm/instructions",
  "illicit/violent",
]);

type ModerationInput = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
const resultSchema = z.object({ flagged: z.boolean(), categories: z.record(z.string(), z.boolean()) });
const responseSchema = z.object({ results: z.array(resultSchema).min(1) });

export interface OpenAIModeratorOptions {
  apiKey: string;
  fetch?: typeof fetch;
}

function verdictFrom(results: z.infer<typeof resultSchema>[]): ModerationVerdict {
  const flagged = new Set<string>();
  for (const r of results) {
    for (const [cat, on] of Object.entries(r.categories)) if (on) flagged.add(cat);
    if (r.flagged && flagged.size === 0) flagged.add("flagged");
  }
  if (flagged.size === 0) return { decision: "allow" };
  const reasons = [...flagged].sort().map((c) => `openai:${c}`);
  return [...flagged].some((c) => REJECT.has(c)) ? { decision: "reject", reasons } : { decision: "review", reasons };
}

export function createOpenAIModerator(opts: OpenAIModeratorOptions): Moderator {
  const doFetch = opts.fetch ?? fetch;

  async function call(input: ModerationInput[]): Promise<ModerationVerdict> {
    const res = await doFetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: `Bearer ${opts.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, input }),
      signal: AbortSignal.timeout(externalTimeout(TIMEOUT_MS)),
    });
    if (!res.ok) throw new Error(`OpenAI moderation HTTP ${res.status}`);
    const { results } = responseSchema.parse(await res.json());
    return verdictFrom(results);
  }

  return {
    async checkText(texts) {
      const input = texts.filter((t) => t && t.trim()).map((t) => ({ type: "text" as const, text: t.slice(0, MAX_TEXT_CHARS) }));
      if (input.length === 0) return { decision: "allow" };
      return call(input);
    },
    async checkImage(image) {
      try {
        // Downscale: keeps the request small and is plenty for classification.
        const small = await sharp(image, { limitInputPixels: 120_000_000 })
          .rotate()
          .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toBuffer();
        return await call([{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${small.toString("base64")}` } }]);
      } catch {
        return { decision: "review", reasons: ["image_moderation_error"] };
      }
    },
  };
}
