/** User free-text sanitizing for messages and from-lines. Pure. Emoji are kept; the renderer decides. */

// C0 controls except \n (tabs/CR are normalized before this runs), DEL, and C1 controls.
const CONTROL_RE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g;
// Bidi embeddings/overrides (LRE, RLE, PDF, LRO, RLO) and isolates (LRI, RLI, FSI, PDI).
const BIDI_RE = /[‪-‮⁦-⁩]/g;

export const TEXT_WARNINGS = {
  controls: "Removed invisible control characters from the text.",
  bidi: "Removed bidirectional override characters from the text.",
} as const;

export function sanitizeText(s: string): { text: string; warnings: string[] } {
  const warnings: string[] = [];
  let text = s.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ");

  const withoutControls = text.replace(CONTROL_RE, "");
  if (withoutControls !== text) warnings.push(TEXT_WARNINGS.controls);
  text = withoutControls;

  const withoutBidi = text.replace(BIDI_RE, "");
  if (withoutBidi !== text) warnings.push(TEXT_WARNINGS.bidi);
  text = withoutBidi;

  text = text
    .replace(/[  ]+$/gm, "") // whitespace-only lines count as blank
    .replace(/\n{4,}/g, "\n\n\n") // at most 2 consecutive blank lines
    .trim();

  return { text, warnings };
}
