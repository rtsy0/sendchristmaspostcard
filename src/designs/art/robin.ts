import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, scatter, type Design } from "../kit";

export const robin: Design = {
  id: "robin",
  name: "Little Robin",
  description: "A red-breasted robin perched on a snowy twig, drawn in warm ink.",
  tags: ["robin", "nature", "illustration"],
  kind: "design",
  hasGreeting: true,
  accent: "#ad4939",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const vertical = c.shape !== "landscape";
    const x = c.W * (vertical ? .48 : .69);
    const y = c.H * (vertical ? .43 : .54);
    return `${c.open('<radialGradient id="breast"><stop stop-color="#e89661"/><stop offset="1" stop-color="#ba4e39"/></radialGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="#f1e7d4"/>
      <circle cx="${x}" cy="${y - 35}" r="250" fill="#e9d8bd"/>
      ${scatter(451, 150, { x: 0, y: 0, w: c.W, h: c.H }, [1, 5], "#fff9ef", [0.35, 1])}
      <g transform="translate(${x} ${y})">
        <path d="M-300 131Q-50 167 279 119m-75 10 69 -57m-428 79-49 -57" stroke="#7b6451" stroke-width="13" stroke-linecap="round" fill="none"/>
        <path d="M-263 127q96 20 195 15m149 -5 144 -17M207 120l54 -41" stroke="#fff9ee" stroke-width="12" stroke-linecap="round"/>
        <path d="M-118 38l-128 62 142 -9z" fill="#6a5246"/>
        <path d="M1 83l-9 65 26 3m40 -68 9 58 22 -6" stroke="#7c4c36" stroke-width="7" stroke-linecap="round" fill="none"/>
        <path d="M-156 2C-96 -37 -47 -116 22 -132c70 -17 118 18 123 67C193 57 115 109 11 109c-76 0 -134 -39 -167 -107Z" fill="#8a6e57"/>
        <path d="M53 -123c67 -12 97 37 96 62C200 29 147 111 53 102c-54 -5 -60 -51 -56 -83 4 -46 41 -67 56 -142Z" fill="url(#breast)"/>
        <path d="M-125 9q67 -77 122 -27 13 19 -12 48 -54 60 -110 -21Z" fill="#6d574a"/>
        <path d="M-96 12q38 8 67 -12m-48 38q28 -2 50 -17" fill="none" stroke="#d2af8b" stroke-width="3" stroke-linecap="round" opacity=".72"/>
        <circle cx="94" cy="-74" r="13" fill="#362a29"/><circle cx="98" cy="-78" r="4" fill="#fff2dc"/>
        <path d="M143 -65l44 10 -41 11Z" fill="#524035"/>
        <circle cx="246" cy="89" r="10" fill="#ae473e"/><circle cx="268" cy="89" r="8" fill="#ae473e"/>
      </g>
      ${fittedText({ family: FAMILY.frauncesItalic, fill: "#713d36", text: greeting(greetingLang, "long"), x: c.safe, y: c.H * (vertical ? .7 : .22), width: vertical ? c.W - 2 * c.safe : c.W * .44 - c.safe, height: c.H * (vertical ? .2 : .43), maxSize: 115, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
