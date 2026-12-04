import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, scatter, type Design } from "../kit";

export const windowGlow: Design = {
  id: "window-glow",
  name: "Window Glow",
  description: "A glowing candle through an arched window, surrounded by drifting snow.",
  tags: ["cosy", "candle", "window"],
  kind: "design",
  hasGreeting: true,
  accent: "#734455",
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const vertical = c.shape !== "landscape";
    const wx = c.W * (vertical ? 0.5 : 0.26);
    const wy = c.H * (vertical ? 0.39 : 0.51);
    return `${c.open('<radialGradient id="candle"><stop stop-color="#fff5c3"/><stop offset=".65" stop-color="#efbd72"/><stop offset="1" stop-color="#bd795c"/></radialGradient><pattern id="wall" width="116" height="70" patternUnits="userSpaceOnUse"><path d="M0 0h116M0 35h116M58 0v35M0 35v35" fill="none" stroke="#ad7581" stroke-width="2" opacity=".18"/></pattern>')}
      <rect width="${c.W}" height="${c.H}" fill="#573447"/>
      <rect width="${c.W}" height="${c.H}" fill="url(#wall)"/>
      ${scatter(501, 180, { x: 0, y: 0, w: c.W, h: c.H }, [1, 4.7], "#f2dbd8", [0.2, 0.77])}
      <g transform="translate(${wx} ${wy})">
        <path d="M-180 217v-161a180 180 0 0 1 360 0v161Z" fill="#45293c"/>
        <path d="M-152 188V36a152 152 0 0 1 304 0v152Z" fill="url(#candle)" stroke="#d3a184" stroke-width="12"/>
        <path d="M-152 38h304M0 -116v154" stroke="#784b53" stroke-width="10"/>
        <path d="M-152 188q44 -39 110 -16t113 4q47 -16 81 -5v17Z" fill="#fff1d2"/>
        <rect x="-24" y="106" width="48" height="72" rx="5" fill="#fcf1d2"/>
        <path d="M0 105c-31 -5 -22 -21 3 -55 -8 19 29 44 -3 55Z" fill="#fff9d6"/>
        <path d="M-186 201h372" stroke="#d3a184" stroke-width="13" stroke-linecap="round"/>
        <path d="M-186 188q43 -20 81 0t81 0t81 0t81 0" fill="none" stroke="#f8e4de" stroke-width="9" stroke-linecap="round"/>
      </g>
      ${fittedText({ family: FAMILY.frauncesItalic, fill: "#ffe6b4", text: greeting(greetingLang, "long"), x: vertical ? c.safe : c.W * .51, y: c.H * (vertical ? .67 : .28), width: c.W - c.safe - (vertical ? c.safe : c.W * .51), height: c.H * (vertical ? .24 : .42), maxSize: 130, maxLines: 3 }).svg}
    ${c.close}`;
  },
};
