import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, star, type Design } from "../kit";

export const abstractSpruce: Design = {
  id: "abstract-spruce",
  name: "Abstract Spruce",
  description: "Offset arcs, bold spruce shapes and a pop of apricot in a modern print.",
  tags: ["abstract", "modern", "geometric"],
  kind: "design",
  hasGreeting: true,
  accent: "#d05443",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const vertical = c.shape !== "landscape";
    const x = c.W * (vertical ? .52 : .7);
    const y = c.H * (vertical ? .37 : .49);
    const lines = Array.from({ length: 8 }, (_, i) => `<path d="M${n(83 + i * 18)} 157a${175 - i * 15} ${175 - i * 15} 0 0 0 -${n(106 + i * 3)} -${n(308 - i * 25)}" fill="none" stroke="#f4b77c" stroke-width="5"/>`).join("");
    return `${c.open()}
      <rect width="${c.W}" height="${c.H}" fill="#f7ead6"/>
      <path d="M0 ${c.H * .86} Q${c.cx} ${c.H * .96} ${c.W} ${c.H * .76}V${c.H + 4}H0Z" fill="#dda16d"/>
      <g transform="translate(${x} ${y})">
        <circle cx="70" cy="-67" r="219" fill="#e4644f"/>
        <path d="M-115 -190L31 66h-58L70 210h-356l103 -144h-51Z" fill="#294f44"/>
        <path d="M105 144a125 125 0 0 0 250 0Z" fill="#4a7190"/>
        ${lines}
        <polygon points="${star(-169, -171, 49, 18, 4)}" fill="#e1a354"/>
      </g>
      ${fittedText({ family: FAMILY.bricolageCondensed, fill: "#294f44", text: greeting(greetingLang, "long"), x: c.safe, y: c.H * (vertical ? .63 : .22), width: vertical ? c.W - 2 * c.safe : c.W * .46 - c.safe, height: c.H * (vertical ? .21 : .41), maxSize: 145, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
