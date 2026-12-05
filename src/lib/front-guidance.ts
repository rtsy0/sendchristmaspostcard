/**
 * What agents are told about the card front on every surface that offers one (MCP instructions and tools,
 * WebMCP, OpenAPI, /agents, llms.txt, SKILL.md): which fronts to offer, and how to make artwork that prints well.
 * Sizes come from the print profiles, so this text never holds its own copy of them.
 */
import { IDEAL_PHOTO_PX, PHOTO_SAFE_MARGIN_PX } from "@/core/photo-size";
import { CARD_SIZE } from "@/lib/display";

/** Agents left alone list the ready-made designs and never mention that the front can be custom. */
export const FRONT_CHOICE =
  "Before choosing the front, offer the user both options: one of the ready-made designs, or a custom front from their own photo or an image you create for them, if you can generate images.";

const { width, height } = IDEAL_PHOTO_PX;

/** For agents that generate the front image themselves. */
export const CUSTOM_ART_GUIDANCE = `To create a front image: the card is ${CARD_SIZE}. Make flat artwork that fills a ${width} × ${height} px landscape or ${height} × ${width} px portrait canvas, with text, faces and key details at least ${PHOTO_SAFE_MARGIN_PX} px from every edge: the edge is trimmed off, and US cards are cropped a little more. Leave out borders, card mock-ups, stamps and addresses, and check any lettering for spelling. If your image tool cannot make that size, use the closest shape it offers, such as 4:3 or 3:2; the image is centre-cropped to fill the card.`;
