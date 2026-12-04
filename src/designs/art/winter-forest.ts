import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, pts, rng, scatter, type Design } from "../kit";

export const winterForest: Design = {
  id: "winter-forest",
  name: "Winter Forest",
  description: "Ink-green firs and fine flurries in a misty winter woodland.",
  tags: ["forest", "snow", "evergreen"],
  kind: "design",
  hasGreeting: true,
  accent: "#345f59",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const rand = rng(762);
    const banks = ["#a6bcb5", "#73958d", "#345f59"].map((fill, row) => {
      const by = c.H * (0.77 + row * 0.095);
      const trees = Array.from({ length: 10 + row * 3 }, (_, i) => {
        const x = c.W * (i / (9 + row * 3)) + (rand() - 0.5) * 55;
        const y = by + rand() * 63;
        const h = (112 + rand() * 120) * (1 + row * 0.09);
        const w = h * 0.32;
        return `<polygon points="${pts([[x, y - h], [x + w * .51, y - h * .53], [x + w * .35, y - h * .55], [x + w * .76, y - h * .28], [x + w * .54, y - h * .3], [x + w, y], [x - w, y], [x - w * .49, y - h * .33], [x - w * .67, y - h * .31], [x - w * .36, y - h * .57], [x - w * .49, y - h * .53]])}" fill="${fill}"/>`;
      }).join("");
      return `${trees}<path d="M0 ${n(by + 10)}Q${n(c.W * 0.3)} ${n(by + 90)} ${n(c.W * 0.55)} ${n(by + 40)}T${c.W} ${n(by + 30)}V${c.H + 72}H0Z" fill="${fill}"/>`;
    }).join("");
    return `${c.open('<linearGradient id="mist" x2="0" y2="1"><stop stop-color="#f6eee1"/><stop offset="1" stop-color="#c5d5cd"/></linearGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#mist)"/>
      <circle cx="${c.W * .8}" cy="${c.H * .47}" r="62" fill="#e1af8f" opacity=".58"/>
      ${banks}
      ${scatter(93, 220, { x: 0, y: 0, w: c.W, h: c.H }, [1.2, 4], "#fff9ec", [0.26, 0.9])}
      ${fittedText({ family: FAMILY.frauncesSemi, fill: "#284d46", text: greeting(greetingLang, "long"), x: c.safe, y: c.H * .12, width: c.W - 2 * c.safe, height: c.H * .27, maxSize: 125, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
