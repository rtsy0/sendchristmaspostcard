import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, scatter, star, type Design } from "../kit";

export const silentNight: Design = {
  id: "silent-night",
  name: "Silent Night",
  description: "A warm guiding star above midnight-blue mountain silhouettes.",
  tags: ["starry-night", "mountains", "navy"],
  kind: "design",
  hasGreeting: true,
  accent: "#293867",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const sy = c.H * 0.32;
    return `${c.open('<linearGradient id="night" x2="0" y2="1"><stop stop-color="#121b3b"/><stop offset="1" stop-color="#596583"/></linearGradient><radialGradient id="glow"><stop stop-color="#f5d6a5" stop-opacity=".46"/><stop offset="1" stop-color="#f5d6a5" stop-opacity="0"/></radialGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#night)"/>
      ${scatter(811, 148, { x: 0, y: 0, w: c.W, h: c.H * 0.73 }, [0.7, 3.8], "#e4e6f4", [0.2, 0.95])}
      <circle cx="${c.cx}" cy="${sy}" r="175" fill="url(#glow)"/>
      <polygon points="${star(c.cx, sy, 116, 22, 4)}" fill="#f9dda4"/>
      <polygon points="${star(c.cx, sy, 64, 15, 4, -45)}" fill="#fff3d4"/>
      <path d="M0 ${n(c.H * 0.72)}l${n(c.W * 0.29)} -149 88 58 51 -28 ${n(c.W * 0.18)} 108 ${n(c.W * 0.25)} -145 L${c.W} ${n(c.H * 0.64)}V${c.H + 5}H0Z" fill="#515d82"/>
      <path d="M0 ${n(c.H * 0.72)} Q${n(c.W * 0.3)} ${n(c.H * 0.92)} ${n(c.W * 0.62)} ${n(c.H * 0.72)} T${c.W} ${n(c.H * 0.81)}V${c.H + 5}H0Z" fill="#252f55"/>
      ${fittedText({ family: FAMILY.frauncesLight, text: greeting(greetingLang, "long"), fill: "#fae5ba", x: c.safe, y: c.H * 0.54, width: c.W - 2 * c.safe, height: c.H * 0.23, maxSize: 112, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
