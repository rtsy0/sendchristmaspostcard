import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { canvas, greeting, n, pts, rng, scatter, type Design } from "../kit";

const C = {
  skyTop: "#14213f",
  skyMid: "#3b4677",
  skyLow: "#c98f93",
  horizon: "#efc4a4",
  farHill: "#6f7fae",
  midHill: "#b9c4e0",
  nearSnow: "#e9edf6",
  wall: "#283255",
  wallAlt: "#3a3f6a",
  roof: "#f4f6fb",
  window: "#ffcf73",
  moon: "#f8ead0",
  text: "#fbf1de",
};

function hill(y: number, amp: number, W: number, H: number, seed: number, fill: string): string {
  const rand = rng(seed);
  const steps = 6;
  let d = `M -10 ${n(y)}`;
  for (let i = 0; i < steps; i++) {
    const x1 = ((i + 0.5) / steps) * W;
    const x2 = ((i + 1) / steps) * W + 10;
    const y1 = y - amp * (0.3 + rand() * 0.9);
    const y2 = y - amp * rand() * 0.4;
    d += ` Q ${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)}`;
  }
  d += ` L ${n(W + 10)} ${n(H + 10)} L -10 ${n(H + 10)} Z`;
  return `<path d="${d}" fill="${fill}"/>`;
}

/** A small gabled house with a snowy roof and lit windows; (x, base) is the bottom-left corner. */
function house(x: number, base: number, w: number, h: number, wall: string, lit: number[], seed: number): string {
  const roofH = w * 0.42;
  const out: string[] = [];
  out.push(`<rect x="${n(x)}" y="${n(base - h)}" width="${n(w)}" height="${n(h)}" fill="${wall}"/>`);
  out.push(`<polygon points="${pts([[x - w * 0.08, base - h + 2], [x + w / 2, base - h - roofH], [x + w * 1.08, base - h + 2]])}" fill="${wall}"/>`);
  out.push(
    `<polygon points="${pts([[x - w * 0.1, base - h + 4], [x + w / 2, base - h - roofH - 4], [x + w * 1.1, base - h + 4], [x + w * 1.04, base - h + 12], [x + w / 2, base - h - roofH + 8], [x - w * 0.04, base - h + 12]])}" fill="${C.roof}"/>`,
  );
  const rand = rng(seed);
  const ww = w * 0.2;
  const wh = ww * 1.25;
  const cols = [x + w * 0.22, x + w * 0.58];
  lit.forEach((on, i) => {
    const wx = cols[i % 2];
    const wy = base - h + h * 0.22 + Math.floor(i / 2) * (wh + h * 0.12);
    if (on) {
      out.push(`<circle cx="${n(wx + ww / 2)}" cy="${n(wy + wh / 2)}" r="${n(ww * 1.6)}" fill="url(#glow)"/>`);
      out.push(`<rect x="${n(wx)}" y="${n(wy)}" width="${n(ww)}" height="${n(wh)}" fill="${C.window}"/>`);
      out.push(`<line x1="${n(wx + ww / 2)}" y1="${n(wy)}" x2="${n(wx + ww / 2)}" y2="${n(wy + wh)}" stroke="${wall}" stroke-width="${n(ww * 0.1)}"/>`);
    } else {
      out.push(`<rect x="${n(wx)}" y="${n(wy)}" width="${n(ww)}" height="${n(wh)}" fill="#1b2240" fill-opacity="${(0.5 + rand() * 0.3).toFixed(2)}"/>`);
    }
  });
  // Chimney.
  out.push(`<rect x="${n(x + w * 0.7)}" y="${n(base - h - roofH * 0.75)}" width="${n(w * 0.12)}" height="${n(roofH * 0.5)}" fill="${wall}"/>`);
  out.push(`<rect x="${n(x + w * 0.68)}" y="${n(base - h - roofH * 0.78)}" width="${n(w * 0.16)}" height="${n(6)}" fill="${C.roof}"/>`);
  return out.join("");
}

function church(x: number, base: number, w: number, h: number): string {
  const tw = w * 0.42;
  const spire = h * 0.9;
  return [
    `<rect x="${n(x)}" y="${n(base - h)}" width="${n(w)}" height="${n(h)}" fill="${C.wallAlt}"/>`,
    `<polygon points="${pts([[x - 6, base - h + 2], [x + w * 0.55, base - h - w * 0.35], [x + w + 6, base - h + 2]])}" fill="${C.roof}"/>`,
    `<rect x="${n(x + w * 0.05)}" y="${n(base - h * 1.7)}" width="${n(tw)}" height="${n(h * 1.7)}" fill="${C.wall}"/>`,
    `<polygon points="${pts([[x + w * 0.05 - 4, base - h * 1.7 + 2], [x + w * 0.05 + tw / 2, base - h * 1.7 - spire], [x + w * 0.05 + tw + 4, base - h * 1.7 + 2]])}" fill="${C.wall}"/>`,
    `<polygon points="${pts([[x + w * 0.05 + tw / 2, base - h * 1.7 - spire], [x + w * 0.05 + tw * 0.62, base - h * 1.7 - spire * 0.6], [x + w * 0.05 + tw * 0.5, base - h * 1.7 - spire * 0.55]])}" fill="${C.roof}"/>`,
    `<circle cx="${n(x + w * 0.05 + tw / 2)}" cy="${n(base - h * 1.25)}" r="${n(tw * 0.22)}" fill="${C.window}"/>`,
    `<rect x="${n(x + w * 0.62)}" y="${n(base - h * 0.62)}" width="${n(w * 0.16)}" height="${n(h * 0.4)}" rx="${n(w * 0.08)}" fill="${C.window}"/>`,
  ].join("");
}

function pineSil(x: number, base: number, h: number, fill: string): string {
  const w = h * 0.5;
  return `<polygon points="${pts([[x, base - h], [x + w * 0.28, base - h * 0.62], [x + w * 0.18, base - h * 0.62], [x + w * 0.5, base - h * 0.12], [x - w * 0.5, base - h * 0.12], [x - w * 0.18, base - h * 0.62], [x - w * 0.28, base - h * 0.62]])}" fill="${fill}"/><rect x="${n(x - w * 0.05)}" y="${n(base - h * 0.13)}" width="${n(w * 0.1)}" height="${n(h * 0.13)}" fill="${fill}"/>`;
}

export const villageDusk: Design = {
  id: "village-dusk",
  name: "Village at Dusk",
  description: "A snowy hillside village at blue hour: rose-gold horizon, lit windows, a little church and soft falling snow.",
  tags: ["village", "snow", "dusk", "night", "illustrated", "cosy"],
  kind: "design",
  hasGreeting: true,
  accent: C.wall,
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${C.skyTop}"/><stop offset="0.45" stop-color="${C.skyMid}"/><stop offset="0.78" stop-color="${C.skyLow}"/><stop offset="1" stop-color="${C.horizon}"/></linearGradient>
      <radialGradient id="glow"><stop offset="0" stop-color="${C.window}" stop-opacity="0.55"/><stop offset="1" stop-color="${C.window}" stop-opacity="0"/></radialGradient>
      <radialGradient id="moonGlow"><stop offset="0.3" stop-color="${C.moon}" stop-opacity="0.35"/><stop offset="1" stop-color="${C.moon}" stop-opacity="0"/></radialGradient>`;
    const ground = c.H * (c.shape === "portrait" ? 0.7 : 0.66);
    const sky = `<rect width="${n(c.W)}" height="${n(c.H)}" fill="url(#sky)"/>`;
    const stars = scatter(3, Math.round(c.W * 0.08), { x: 0, y: 0, w: c.W, h: ground * 0.55 }, [1.2, 2.8], "#ffffff", [0.4, 0.95]);
    const mx = c.W - c.safe - 60;
    const my = c.safe + 70;
    const moon = `<circle cx="${n(mx)}" cy="${n(my)}" r="140" fill="url(#moonGlow)"/><path d="M ${n(mx)} ${n(my - 46)} a 46 46 0 1 0 0 92 a 36 36 0 1 1 0 -92 Z" fill="${C.moon}" transform="rotate(-25 ${n(mx)} ${n(my)})"/>`;
    const far = hill(ground - 40, 90, c.W, c.H, 21, C.farHill);
    const mid = hill(ground + 10, 50, c.W, c.H, 8, C.midHill);
    // Village sits on the mid hill, centred.
    const vw = Math.min(c.W - 2 * c.safe, 900);
    const vx = c.cx - vw / 2;
    const base = ground + 40;
    const hu = vw / 9;
    const village = [
      pineSil(vx + hu * 0.2, base + 6, hu * 1.3, "#2f3b63"),
      house(vx + hu * 0.6, base, hu * 1.1, hu * 0.9, C.wall, [1, 0, 0, 1], 1),
      house(vx + hu * 2.0, base + 8, hu * 0.9, hu * 0.7, C.wallAlt, [0, 1], 2),
      church(vx + hu * 3.3, base, hu * 1.5, hu * 1.0),
      house(vx + hu * 5.2, base + 4, hu * 1.2, hu * 1.05, C.wall, [1, 1, 0, 1], 3),
      house(vx + hu * 6.7, base + 10, hu * 0.85, hu * 0.7, C.wallAlt, [1, 0], 4),
      pineSil(vx + hu * 7.95, base + 8, hu * 1.6, "#2f3b63"),
      pineSil(vx + hu * 8.6, base + 10, hu * 1.1, "#2f3b63"),
    ].join("");
    const near = `<path d="M -10 ${n(base + 2)} Q ${n(c.W * 0.3)} ${n(base - 20)} ${n(c.W * 0.55)} ${n(base + 6)} T ${n(c.W + 10)} ${n(base - 4)} L ${n(c.W + 10)} ${n(c.H + 10)} L -10 ${n(c.H + 10)} Z" fill="${C.nearSnow}"/>`;
    const foreground = `<path d="M -10 ${n(c.H - (c.H - base) * 0.35)} Q ${n(c.W * 0.4)} ${n(c.H - (c.H - base) * 0.6)} ${n(c.W + 10)} ${n(c.H - (c.H - base) * 0.3)} L ${n(c.W + 10)} ${n(c.H + 10)} L -10 ${n(c.H + 10)} Z" fill="#ffffff" fill-opacity="0.55"/>`;
    const snow = scatter(17, Math.round(c.W * 0.12), { x: 0, y: 0, w: c.W, h: c.H }, [2, 5.5], "#ffffff", [0.45, 0.9]);
    const textTop = c.safe + 30;
    const textH = Math.min(260, ground - 180 - textTop);
    const g = fittedText({
      family: FAMILY.frauncesItalic,
      text: greeting(greetingLang, "short"),
      x: c.safe + 20,
      y: textTop,
      width: c.shape === "portrait" ? c.W - 2 * c.safe - 40 : c.W - 2 * c.safe - 260,
      height: textH,
      maxSize: 140,
      maxLines: 2,
      fill: C.text,
      anchor: c.shape === "portrait" ? "middle" : "start",
    });
    return `${c.open(defs)}${sky}${stars}${moon}${far}${mid}${village}${near}${foreground}${snow}${g.svg}${c.close}`;
  },
};
