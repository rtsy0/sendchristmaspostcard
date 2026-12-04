import { FAMILY } from "@/server/render/fonts";
import { fittedText } from "@/server/render/text";
import { by, canvas, greeting, n, pts, rng, type Design } from "../kit";

const C = {
  paper: "#efe3c8",
  teal: "#1f6e69",
  mustard: "#e2a42b",
  vermilion: "#d24a26",
  ink: "#20333a",
  grain: "#7a6236",
};

/** A mid-century starburst: thin rays with dotted tips. */
function burst(x: number, y: number, r: number, colour: string, rays = 8): string {
  const out: string[] = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const len = i % 2 === 0 ? r : r * 0.6;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    out.push(`<line x1="${n(x)}" y1="${n(y)}" x2="${n(ex)}" y2="${n(ey)}" stroke="${colour}" stroke-width="${n(r * 0.06)}" stroke-linecap="round"/>`);
    out.push(`<circle cx="${n(ex)}" cy="${n(ey)}" r="${n(r * 0.09)}" fill="${colour}"/>`);
  }
  out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.16)}" fill="${colour}"/>`);
  return out.join("");
}

/** Stacked trapezoid tiers with an off-register mustard print underneath. */
function pine(x: number, top: number, w: number, h: number): string {
  const tiers = 4;
  const shapes: Array<Array<[number, number]>> = [];
  for (let i = 0; i < tiers; i++) {
    const t = top + (i * h * 0.86) / tiers;
    const b = t + (h * 0.86) / tiers + h * 0.06;
    const topHalf = i === 0 ? 0 : (w / 2) * (0.16 + i * 0.1);
    const botHalf = (w / 2) * (0.42 + i * 0.19);
    shapes.push([
      [x - topHalf, t],
      [x + topHalf, t],
      [x + botHalf, b],
      [x - botHalf, b],
    ]);
  }
  const off = w * 0.035;
  const under = shapes.map((s) => `<polygon points="${pts(s.map(([a, b]) => [a + off, b + off * 0.8]))}" fill="${C.mustard}"/>`).join("");
  const over = shapes.map((s) => `<polygon points="${pts(s)}" fill="${C.teal}" fill-opacity="0.94"/>`).join("");
  const trunkW = w * 0.09;
  const trunk = `<rect x="${n(x - trunkW / 2)}" y="${n(top + h * 0.92)}" width="${n(trunkW)}" height="${n(h * 0.1)}" fill="${C.ink}"/>`;
  // Little ornaments: vermilion dots placed along the tiers.
  const dots: string[] = [];
  const rand = rng(5);
  for (let i = 1; i < tiers; i++) {
    const s = shapes[i];
    const y = s[2][1] - h * 0.05;
    for (let k = 0; k < i + 1; k++) {
      const f = (k + 0.5) / (i + 1) - 0.5 + (rand() - 0.5) * 0.08;
      const half = (s[2][0] - x) * 0.78;
      dots.push(`<circle cx="${n(x + f * 2 * half)}" cy="${n(y)}" r="${n(w * 0.022)}" fill="${C.paper}"/>`);
    }
  }
  const starR = w * 0.1;
  return `${under}${trunk}${over}${dots.join("")}${burst(x, top - starR * 0.4, starR, C.vermilion)}`;
}

export const atomicPine: Design = {
  id: "atomic-pine",
  name: "Atomic Pine",
  description: "Mid-century screen print: a stacked teal pine with off-register mustard, vermilion starbursts and bold condensed type on warm paper.",
  tags: ["mid-century", "retro", "screen print", "tree", "bold type"],
  kind: "design",
  hasGreeting: true,
  accent: C.vermilion,
  svg({ width, height, bleedPx, greetingLang }) {
    const c = canvas(width, height, bleedPx);
    const grain = (() => {
      const rand = rng(99);
      const out: string[] = [];
      for (let i = 0; i < 900; i++) {
        out.push(`<circle cx="${n(rand() * c.W)}" cy="${n(rand() * c.H)}" r="${n(0.8 + rand() * 1.6)}" fill="${C.grain}" fill-opacity="${(0.05 + rand() * 0.1).toFixed(2)}"/>`);
      }
      return out.join("");
    })();
    const text = greeting(greetingLang, "long").toUpperCase();
    let art: string;
    let box: { x: number; y: number; w: number; h: number };
    if (c.shape === "landscape") {
      const tw = c.H * 0.6;
      art = pine(c.safe + tw * 0.62, c.safe + 70, tw, c.H - 2 * c.safe - 90);
      box = { x: c.safe + tw * 1.35, y: c.safe + 40, w: c.W - c.safe * 2 - tw * 1.35, h: c.H - 2 * c.safe - 80 };
    } else {
      const tw = by(c, { landscape: 0, portrait: c.W * 0.62, square: c.W * 0.46 });
      const th = by(c, { landscape: 0, portrait: c.H * 0.5, square: c.H * 0.5 });
      art = pine(c.cx, c.safe + 70, tw, th);
      const top = c.safe + 70 + th + 50;
      box = { x: c.safe + 20, y: top, w: c.W - 2 * c.safe - 40, h: c.H - c.safe - top };
    }
    const bursts = [
      burst(c.W - c.safe - 30, c.safe + 40, 34, C.mustard),
      burst(c.safe + 20, c.H - c.safe - 10, 26, C.teal),
      burst(c.W * 0.58, c.H - c.safe * 0.9, 18, C.vermilion, 6),
    ].join("");
    const g = fittedText({
      family: FAMILY.bricolageCondensed,
      text,
      x: box.x,
      y: box.y,
      width: box.w,
      height: box.h,
      maxSize: 190,
      maxLines: 4,
      lineHeight: 0.98,
      lineBias: 1.02,
      fill: C.ink,
      anchor: c.shape === "landscape" ? "start" : "middle",
    });
    return `${c.open()}<rect width="${n(c.W)}" height="${n(c.H)}" fill="${C.paper}"/>${grain}${bursts}${art}${g.svg}${c.close}`;
  },
};
