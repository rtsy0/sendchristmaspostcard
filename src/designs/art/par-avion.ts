import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { by, canvas, greeting, n, pts, star, type Design } from "../kit";

export const parAvion: Design = {
  id: "par-avion",
  name: "Par Avion",
  description: "An ivory airmail card with a brass star, a midnight stamp and a red-and-blue edge.",
  tags: ["vintage", "airmail", "navy"],
  kind: "design",
  hasGreeting: true,
  accent: "#ad3d35",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const vertical = c.shape !== "landscape";
    const sx = vertical ? c.cx : c.W * 0.73;
    const sy = vertical ? c.H * 0.35 : c.cy;
    const stamp = `<g transform="translate(${sx} ${sy}) rotate(-8)">
      <rect x="-155" y="-180" width="310" height="360" rx="8" fill="#f1e4cc" stroke="#ad3d35" stroke-width="12" stroke-linecap="round" stroke-dasharray="1 20"/>
      <rect x="-135" y="-160" width="270" height="320" rx="5" fill="#263e57"/>
      <rect x="-118" y="-143" width="236" height="286" rx="2" fill="none" stroke="#bfa773" stroke-width="2"/>
      <polygon points="${star(0, -8, 102, 38, 4)}" fill="#e5c27c"/>
      <circle r="75" cy="-8" fill="none" stroke="#e5c27c" stroke-width="2" opacity=".7"/>
      <path d="M-50 105h100" stroke="#e5c27c" stroke-width="3"/>
    </g>`;
    const cancellation = [-1, 0, 1].map((row) =>
      `<path d="M${sx - 230} ${sy + 90 + row * 20} q48 -32 96 0t96 0t96 0" fill="none" stroke="#ad3d35" stroke-width="4" opacity=".64"/>`,
    ).join("");
    const label = fittedText({
      family: FAMILY.frauncesSemi, fill: "#263e57", text: greeting(greetingLang, "long"),
      x: c.safe, width: vertical ? c.W - 2 * c.safe : c.W * 0.52 - c.safe,
      y: vertical ? c.H * 0.57 : c.H * 0.23, height: c.H * 0.28, maxSize: 106, maxLines: 3,
    });
    const corner = 68;
    const border = pts([[corner, corner], [c.W - corner, corner], [c.W - corner, c.H - corner], [corner, c.H - corner]]);
    return `${c.open('<pattern id="airmail" width="136" height="136" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0h38v136H0z" fill="#ad3d35"/><path d="M68 0h38v136H68z" fill="#263e57"/></pattern>')}
      <rect width="${c.W}" height="${c.H}" fill="#f6eddc"/>
      <rect width="${c.W}" height="${c.H}" fill="url(#airmail)"/>
      <rect x="55" y="55" width="${c.W - 110}" height="${c.H - 110}" fill="#f6eddc"/>
      <polygon points="${border}" fill="none" stroke="#bba682" stroke-width="2"/>
      ${stamp}${cancellation}${label.svg}
      <path d="M${n(by(c, { landscape: c.W * 0.28, portrait: c.cx, square: c.cx }) - 50)} ${n(c.H * (vertical ? 0.9 : 0.74))}h100" stroke="#ad3d35" stroke-width="5"/>
      ${c.close}`;
  },
};
