import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, containRect, greeting, image, n, scatter, type Design } from "../kit";

export const frameEvergreen: Design = {
  id: "frame-evergreen",
  name: "Evergreen Frame",
  description: "An evergreen surround with hand-drawn pine needles and red winter berries.",
  tags: ["photo", "evergreen", "botanical"],
  kind: "frame",
  hasGreeting: true,
  accent: "#345f4f",
  svg({ width, height, bleedPx, greetingLang, greeting: showGreeting = true, photo }) {
    const c = canvas(width, height, bleedPx);
    const inset = c.safe + 24;
    const caption = showGreeting ? 120 : 0;
    const slot = { x: inset, y: inset, w: c.W - 2 * inset, h: c.H - 2 * inset - caption };
    const rect = photo ? containRect(photo, slot) : slot;
    const corners = [
      [c.safe, c.safe, 24],
      [c.W - c.safe, c.safe, 116],
      [c.W - c.safe, c.H - c.safe - caption, 205],
      [c.safe, c.H - c.safe - caption, 295],
    ].map(([x, y, angle]) => {
      const needles = Array.from({ length: 10 }, (_, i) => {
        const offset = i * 19;
        const length = 65 - i * 3;
        return `<path d="M${offset} 0 q${length / 2} -${length * .7} ${length} -${length} M${offset} 0 q${length / 2} ${length * .7} ${length} ${length}" stroke="${i % 2 ? "#acc2a0" : "#6f9c82"}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
      }).join("");
      return `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="M0 0h210" stroke="#b09a68" stroke-width="4"/>${needles}<circle cx="22" cy="-23" r="13" fill="#c74f50"/><circle cx="47" cy="-16" r="9" fill="#e3806d"/><circle cx="36" cy="8" r="7" fill="#b74345"/></g>`;
    }).join("");
    return `${c.open('<radialGradient id="forest"><stop stop-color="#416c56"/><stop offset="1" stop-color="#213f36"/></radialGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#forest)"/>
      ${scatter(79, 220, { x: 0, y: 0, w: c.W, h: c.H }, [0.8, 3.4], "#dfc99d", [0.2, 0.62])}
      <rect x="${n(rect.x - 7)}" y="${n(rect.y - 7)}" width="${n(rect.w + 14)}" height="${n(rect.h + 14)}" fill="#d9b779"/>
      ${photo ? image(photo.dataUri, rect) : ""}
      ${corners}
      ${showGreeting ? fittedText({ family: FAMILY.frauncesItalic, fill: "#f7e3b1", text: greeting(greetingLang, "long"), x: inset, y: c.H - inset - caption + 15, width: slot.w, height: caption - 20, maxSize: 91, maxLines: 2 }).svg : ""}
    ${c.close}`;
  },
};
