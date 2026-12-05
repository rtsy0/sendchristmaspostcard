import { expect, it } from "vitest";
import { RIVALS, rivalGuide } from "@/content/guides/compare";
import { faq } from "@/content/faq";
import { CARD_SIZE } from "@/lib/display";
import { llmsText } from "@/server/seo/content";

it("states the US card size wherever the card size is stated, since Lob prints US cards at 4 × 6 in", () => {
  expect(CARD_SIZE).toBe("A6 (148 × 105 mm), or the American 4 × 6 in (152 × 102 mm) for cards to the US");
  const look = faq.find((entry) => entry.q === "What does the postcard look like?")!;
  expect(look.a).toContain(CARD_SIZE);
  for (const rival of RIVALS.map(rivalGuide)) expect(rival.body, rival.path).toContain("4 × 6 in");
  expect(llmsText(true)).toContain("US local production uses a 4 × 6 in classic postcard (152 × 102 mm)");
  expect(llmsText(true)).not.toContain("It is the only size we print");
});
