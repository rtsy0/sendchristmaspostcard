import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, rng, scatter, type Design } from "../kit";

export const paperLayers: Design = {
  id: "paper-layers",
  name: "Paper Layers",
  description: "A cut-paper winter landscape in dusty rose, plum and cream.",
  tags: ["papercut", "landscape", "rose"],
  kind: "design",
  hasGreeting: true,
  accent: "#9a5c70",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const colors = ["#d9a1a0", "#b57587", "#875b77", "#5a4666", "#f0d7ca"];
    const hills = colors.map((fill, i) => {
      const y = c.H * (0.50 + i * 0.105);
      const wave = i % 2 ? 85 : -82;
      const path = `M0 ${n(y)} Q${n(c.W * 0.22)} ${n(y + wave * 2)} ${n(c.W * 0.48)} ${n(y + wave / 3)} T${n(c.W)} ${n(y + 9)}V${c.H + 20}H0Z`;
      return `<path d="${path}" fill="#462c50" opacity=".18" transform="translate(0 11)"/><path d="${path}" fill="${fill}"/>`;
    }).join("");
    const rand = rng(65);
    const sprigs = Array.from({ length: 11 }, (_, i) => {
      const x = c.W * (0.1 + (i / 12) * 0.9);
      const y = c.H * (0.92 + rand() * 0.06);
      const h = 16 + rand() * 37;
      return `<path d="M${n(x)} ${n(y)}v-${n(h)}m0 ${n(h * 0.5)}l-11 -7m11 10l10 -8" fill="none" stroke="#9e687d" stroke-width="2.6" stroke-linecap="round"/>`;
    }).join("");
    return `${c.open()}
      <rect width="${c.W}" height="${c.H}" fill="#f5ded5"/>
      <circle cx="${c.W * 0.81}" cy="${c.H * 0.35}" r="76" fill="#f8ede0"/>
      ${scatter(18, 110, { x: 0, y: 0, w: c.W, h: c.H * 0.7 }, [0.8, 3.2], "#fff8ed", [0.25, 0.8])}
      ${hills}${sprigs}
      ${fittedText({ family: FAMILY.frauncesSemi, text: greeting(greetingLang, "long"), fill: "#684259", x: c.safe, y: c.H * 0.12, width: c.W * 0.78 - c.safe, height: c.H * 0.26, maxSize: 110, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
