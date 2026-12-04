import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, containRect, greeting, image, n, scatter, star, type Design } from "../kit";

export const frameSnapshot: Design = {
  id: "frame-snapshot",
  name: "Holiday Snapshot",
  description: "A thick ivory photo mount on a warm tartan backdrop.",
  tags: ["photo", "snapshot", "tartan"],
  kind: "frame",
  hasGreeting: true,
  accent: "#803b46",
  svg({ width, height, bleedPx, greetingLang, greeting: showGreeting = true, photo }) {
    const c = canvas(width, height, bleedPx);
    const inset = c.safe + 45;
    const space = showGreeting ? 154 : 90;
    const slot = { x: inset, y: inset, w: c.W - inset * 2, h: c.H - inset * 2 - space };
    const r = photo ? containRect(photo, slot) : slot;
    return `${c.open('<pattern id="tartan" width="172" height="172" patternUnits="userSpaceOnUse"><rect width="172" height="172" fill="#713747"/><path d="M0 28h172v32H0ZM41 0h32v172H41Z" fill="#b97070" opacity=".55"/><path d="M0 80h172M0 91h172M98 0v172M109 0v172" stroke="#e0b996" stroke-width="2" opacity=".7"/></pattern>')}
      <rect width="${c.W}" height="${c.H}" fill="url(#tartan)"/>
      <rect x="${r.x - 38}" y="${r.y - 24}" width="${r.w + 84}" height="${r.h + space + 33}" fill="#442333" opacity=".5" rx="8"/>
      <rect x="${r.x - 42}" y="${r.y - 36}" width="${r.w + 84}" height="${r.h + space + 31}" fill="#f3e8d2" rx="7"/>
      ${scatter(29, 160, { x: r.x - 40, y: r.y - 32, w: r.w + 80, h: r.h + space + 20 }, [0.5, 2.5], "#936252", [0.08, 0.33])}
      ${photo ? image(photo.dataUri, r) : ""}
      <path d="M${n(r.x - 21)} ${n(r.y + 22)}l90 -55 14 29 -89 52Z" fill="#d4aa70" opacity=".8"/>
      ${showGreeting ? fittedText({ family: FAMILY.caveat, fill: "#713747", text: greeting(greetingLang, "long"), x: r.x, y: r.y + r.h + 12, width: r.w, height: space - 35, maxSize: 102, maxLines: 2 }).svg : `<polygon points="${star(c.cx, r.y + r.h + 40, 23, 8, 4)}" fill="#b17b50"/>`}
    ${c.close}`;
  },
};
