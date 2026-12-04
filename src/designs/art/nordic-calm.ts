import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { by, canvas, greeting, n, pts, scatter, type Design } from "../kit";

const C = {
  snow: "#e9eeec",
  spruce: "#1f4a42",
  sage: "#86a497",
  lingon: "#a3323f",
  brass: "#b8924a",
  ink: "#1f4a42",
};

/** A slender Scandinavian tree: solid, striped or tiered. */
function tree(x: number, base: number, w: number, h: number, style: "solid" | "stripe" | "tier", fill: string): string {
  const trunk = `<rect x="${n(x - w * 0.035)}" y="${n(base - h * 0.06)}" width="${n(w * 0.07)}" height="${n(h * 0.06)}" fill="${C.spruce}"/>`;
  const top = base - h;
  const body = base - h * 0.06;
  if (style === "solid") return trunk + `<polygon points="${pts([[x, top], [x + w / 2, body], [x - w / 2, body]])}" fill="${fill}"/>`;
  if (style === "tier") {
    const out: string[] = [trunk];
    for (let i = 0; i < 3; i++) {
      const t = top + (i * (body - top)) / 3.3;
      const b = top + ((i + 1.25) * (body - top)) / 3.3 + (i === 2 ? (body - top) * 0.04 : 0);
      const half = (w / 2) * ((i + 1.3) / 3.3);
      out.push(`<polygon points="${pts([[x, t], [x + half, Math.min(b, body)], [x - half, Math.min(b, body)]])}" fill="${fill}"/>`);
    }
    return out.join("");
  }
  // Stripe: a triangle cut into horizontal bands.
  const bands = 7;
  const out: string[] = [trunk];
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 0.62) / bands;
    const y0 = top + t0 * (body - top);
    const y1 = top + t1 * (body - top);
    out.push(
      `<polygon points="${pts([[x - (w / 2) * t0, y0], [x + (w / 2) * t0, y0], [x + (w / 2) * t1, y1], [x - (w / 2) * t1, y1]])}" fill="${fill}"/>`,
    );
  }
  return out.join("");
}

export const nordicCalm: Design = {
  id: "nordic-calm",
  name: "Nordic Calm",
  description: "Scandinavian minimal: a quiet row of slender spruces in pine, sage and lingonberry on frosted white, with a small brass star.",
  tags: ["scandinavian", "minimal", "trees", "calm", "modern"],
  kind: "design",
  hasGreeting: true,
  accent: C.spruce,
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const ground = by(c, { landscape: c.H * 0.8, portrait: c.H * 0.8, square: c.H * 0.8 });
    const span = by(c, { landscape: c.W * 0.52, portrait: c.W * 0.7, square: c.W * 0.66 });
    const x0 = c.cx - span / 2;
    const H = by(c, { landscape: 470, portrait: 560, square: 470 });
    const lineup: Array<[number, number, number, "solid" | "stripe" | "tier", string]> = [
      [0.0, 0.58, 0.2, "solid", C.sage],
      [0.17, 0.82, 0.22, "stripe", C.spruce],
      [0.36, 1.0, 0.26, "tier", C.spruce],
      [0.55, 0.72, 0.2, "solid", C.lingon],
      [0.72, 0.9, 0.23, "stripe", C.sage],
      [0.89, 0.62, 0.21, "tier", C.spruce],
    ];
    const trees = lineup.map(([f, hs, ws, style, fill]) => tree(x0 + f * span + (span * 0.11) / 1, ground, H * ws * 1.05, H * hs, style, fill)).join("");
    const tallX = x0 + 0.36 * span + span * 0.11;
    const starY = ground - H - 46;
    const starSvg = `<g transform="translate(${n(tallX)} ${n(starY)})" fill="${C.brass}">
      <polygon points="${pts([[0, -26], [6, -6], [26, 0], [6, 6], [0, 26], [-6, 6], [-26, 0], [-6, -6]])}"/>
    </g>`;
    const snow = scatter(11, 70, { x: 0, y: 0, w: c.W, h: ground - 20 }, [2.5, 6], "#ffffff", [0.7, 1]);
    const groundSvg = `<rect x="0" y="${n(ground)}" width="${n(c.W)}" height="${n(c.H - ground)}" fill="#f6f8f7"/>
      <line x1="${n(c.safe)}" y1="${n(ground)}" x2="${n(c.W - c.safe)}" y2="${n(ground)}" stroke="${C.spruce}" stroke-width="3"/>`;
    const gTop = c.safe + 10;
    const gH = starY - 40 - gTop;
    const g = fittedText({
      family: FAMILY.frauncesLight,
      text: greeting(greetingLang, "short"),
      x: c.safe + 20,
      y: gTop,
      width: c.W - 2 * c.safe - 40,
      height: Math.min(gH, 150),
      maxSize: 110,
      maxLines: 2,
      fill: C.ink,
      letterSpacing: 0.01,
    });
    return `${c.open()}<rect width="${n(c.W)}" height="${n(c.H)}" fill="${C.snow}"/>${snow}${groundSvg}${trees}${starSvg}${g.svg}${c.close}`;
  },
};
