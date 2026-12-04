import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, scatter, star, type Design } from "../kit";

export const gildedGreeting: Design = {
  id: "gilded-greeting",
  name: "Gilded Greeting",
  description: "Gold lettering and fine engraved ornament on deep green.",
  tags: ["typography", "gold", "evergreen"],
  kind: "design",
  hasGreeting: true,
  accent: "#285243",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const inset = c.safe;
    const corners = [
      [inset, inset, 1, 1], [c.W - inset, inset, -1, 1],
      [inset, c.H - inset, 1, -1], [c.W - inset, c.H - inset, -1, -1],
    ].map(([x, y, sx, sy]) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})">
      <path d="M0 137 Q16 50 129 0 M0 94Q38 81 49 37 Q79 48 94 0 M17 0Q41 16 17 42Q3 30 17 0Z" fill="none" stroke="#d7b25f" stroke-width="3"/>
      <circle cx="51" cy="50" r="5" fill="#d7b25f"/></g>`).join("");
    const title = fittedText({
      family: FAMILY.frauncesItalic, text: greeting(greetingLang, "long"), fill: "url(#gilt)",
      x: inset + 64, y: c.cy - 170, width: c.W - 2 * (inset + 64), height: 330,
      maxSize: 200, maxLines: 3, lineHeight: 1.05,
    });
    return `${c.open('<radialGradient id="pine"><stop stop-color="#285144"/><stop offset="1" stop-color="#112e29"/></radialGradient><linearGradient id="gilt" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#fbebae"/><stop offset=".47" stop-color="#d8ae5c"/><stop offset="1" stop-color="#f8dfa0"/></linearGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#pine)"/>
      ${scatter(310, 340, { x: 0, y: 0, w: c.W, h: c.H }, [0.6, 2.4], "#dfc899", [0.06, 0.26])}
      <rect x="${inset}" y="${inset}" width="${c.W - 2 * inset}" height="${c.H - 2 * inset}" rx="14" fill="none" stroke="#d7b25f" stroke-width="3"/>
      ${corners}
      <polygon points="${star(c.cx, c.cy - 240, 32, 12, 4)}" fill="#f2d896"/>
      ${title.svg}
      <path d="M${n(c.cx - 108)} ${n(c.cy + 235)}h216" stroke="#d7b25f" stroke-width="2"/>
      <circle cx="${c.cx}" cy="${c.cy + 235}" r="8" fill="#e8c67d"/>
    ${c.close}`;
  },
};
