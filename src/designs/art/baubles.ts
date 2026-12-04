import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, scatter, star, type Design } from "../kit";

export const baubles: Design = {
  id: "baubles",
  name: "Baubles",
  description: "Painted glass ornaments with engraved stars and stripes on rich cranberry.",
  tags: ["ornaments", "cranberry", "decorative"],
  kind: "design",
  hasGreeting: true,
  accent: "#8e3442",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const hues = ["#dbab61", "#e7a5a2", "#acb79b"];
    const ornaments = [0.23, 0.51, 0.79].map((fraction, i) => {
      const x = c.W * fraction;
      const y = c.H * [0.34, 0.41, 0.29][i];
      const r = [108, 146, 98][i];
      return `<path d="M${x} 0v${n(y - r)}" stroke="#f0cf99" stroke-width="2.5"/>
        <g transform="translate(${x} ${y})">
          <circle cx="7" cy="11" r="${r}" fill="#421725" opacity=".42"/>
          <rect x="-23" y="${-r - 19}" width="46" height="26" rx="5" fill="#f0cc8b"/>
          <circle r="${r}" fill="${hues[i]}"/>
          <circle r="${r - 12}" fill="none" stroke="#4b2434" stroke-width="2" opacity=".6"/>
          <path d="M${-r + 10} -22Q0 -72 ${r - 10} -22M${-r + 10} 22Q0 72 ${r - 10} 22" fill="none" stroke="#fff1d2" stroke-width="3"/>
          <polygon points="${star(0, 0, r * 0.34, r * 0.15, 8)}" fill="#fff1d2"/>
        </g>`;
    }).join("");
    return `${c.open('<radialGradient id="cranberry"><stop stop-color="#9d404b"/><stop offset="1" stop-color="#602531"/></radialGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#cranberry)"/>
      ${scatter(48, 150, { x: 0, y: 0, w: c.W, h: c.H }, [0.9, 3.5], "#f4ce90", [0.18, 0.66])}
      ${ornaments}
      ${fittedText({ family: FAMILY.frauncesLight, text: greeting(greetingLang, "long"), fill: "#fff0ce", x: c.safe, y: c.H * 0.63, width: c.W - 2 * c.safe, height: c.H * 0.26, maxSize: 130, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
