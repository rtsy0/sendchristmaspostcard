import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, containRect, greeting, image, n, scatter, type Design } from "../kit";

export const frameLights: Design = {
  id: "frame-lights",
  name: "String Lights Frame",
  description: "Champagne, apricot and blue lights around a photo on midnight navy.",
  tags: ["photo", "lights", "navy"],
  kind: "frame",
  hasGreeting: true,
  accent: "#405780",
  svg({ width, height, bleedPx, greetingLang, greeting: showGreeting = true, photo }) {
    const c = canvas(width, height, bleedPx);
    const inset = c.safe + 79;
    const caption = showGreeting ? 105 : 0;
    const slot = { x: inset, y: inset, w: c.W - 2 * inset, h: c.H - 2 * inset - caption };
    const r = photo ? containRect(photo, slot) : slot;
    const left = c.safe;
    const right = c.W - c.safe;
    const bulbs = Array.from({ length: 12 }, (_, i) => {
      const f = i / 11;
      const x = left + f * (right - left);
      const y = c.safe + 142 * f * (1 - f);
      const color = ["#f1cb8e", "#d38172", "#8baed1", "#e7e2bb"][i % 4];
      return `<g transform="translate(${n(x)} ${n(y)}) rotate(${(i - 5) * 5})">
        <circle cy="25" r="42" fill="${color}" opacity=".14"/>
        <path d="M-9 0H9v11H-9Z" fill="#7d8f8e"/><ellipse cy="25" rx="13" ry="19" fill="${color}"/>
        <ellipse cx="-4" cy="19" rx="3" ry="7" fill="#fff3d4" opacity=".7"/>
      </g>`;
    }).join("");
    return `${c.open('<radialGradient id="blue"><stop stop-color="#405780"/><stop offset="1" stop-color="#1b2849"/></radialGradient>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#blue)"/>
      ${scatter(99, 210, { x: 0, y: 0, w: c.W, h: c.H }, [0.8, 3], "#d9c6a9", [0.24, 0.8])}
      <rect x="${r.x - 7}" y="${r.y - 7}" width="${r.w + 14}" height="${r.h + 14}" fill="#eacb9b"/>
      ${photo ? image(photo.dataUri, r) : ""}
      <path d="M${n(left - 80)} ${n(c.safe - 16)} Q${c.cx} ${n(c.safe + 89)} ${n(right + 80)} ${n(c.safe - 16)}" stroke="#81908f" stroke-width="3" fill="none"/>${bulbs}
      ${showGreeting ? fittedText({ family: FAMILY.frauncesLight, fill: "#f4dfb8", text: greeting(greetingLang, "long"), x: inset, y: c.H - inset - caption + 25, width: slot.w, height: 100, maxSize: 92, maxLines: 2 }).svg : ""}
    ${c.close}`;
  },
};
