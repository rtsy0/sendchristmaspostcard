/**
 * Dev tool: render every design (landscape, portrait, square) into one contact-sheet PNG.
 * Usage: npx tsx scripts/render-contact-sheet.ts <out.png> [lang] [ids,comma,separated]
 */
import sharp, { type OverlayOptions } from "sharp";
import type { Lang } from "@/core/constants";
import { designs } from "@/designs/registry";
import { renderer } from "@/server/render";
import { samplePhoto } from "./sample-photo";

async function main() {
  const out = process.argv[2] ?? "contact-sheet.png";
  const lang = (process.argv[3] ?? "en") as Lang;
  const only = process.argv[4] ? process.argv[4].split(",") : null;
  const list = designs.filter((d) => !only || only.includes(d.id));
  const photo = await samplePhoto();
  const cell = 400;
  const pad = 24;
  const label = 34;
  const tiles: OverlayOptions[] = [];
  let y = pad;
  for (const d of list) {
    let x = pad;
    for (const [format, orientation] of [["a6", "landscape"], ["a6", "portrait"], ["square", "landscape"]] as const) {
      const front =
        d.kind === "frame"
          ? ({ type: "photo", image: photo, fit: "frame", frameDesignId: d.id, greetingLang: lang } as const)
          : ({ type: "design", designId: d.id, greetingLang: lang } as const);
      const png = await renderer.renderFront({ format, orientation, front, message: "x", font: "print", purpose: "preview" });
      const img = await sharp(png).resize(cell, cell, { fit: "inside" }).png().toBuffer();
      tiles.push({ input: img, left: x, top: y + label });
      x += cell + pad;
    }
    tiles.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${3 * cell}" height="${label}"><text x="0" y="24" font-family="sans-serif" font-size="22" fill="#222">${d.id} · ${d.name} (${lang})</text></svg>`,
      ),
      left: pad,
      top: y,
    });
    y += cell + label + pad;
  }
  await sharp({ create: { width: 3 * cell + 4 * pad, height: y, channels: 3, background: "#d8d8d8" } })
    .composite(tiles)
    .png()
    .toFile(out);
  console.log("wrote", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
