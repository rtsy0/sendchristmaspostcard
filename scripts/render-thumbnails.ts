import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { designs } from "@/designs/registry";
import type { ResolvedFront } from "@/server/contracts";
import { renderer } from "@/server/render";
import { samplePhoto } from "./sample-photo";

async function main() {
  const output = path.join(process.cwd(), "public", "designs");
  await mkdir(output, { recursive: true });
  const image = await samplePhoto();
  for (const design of designs) {
    const front: ResolvedFront = design.kind === "frame"
      ? { type: "photo", image, fit: "frame", frameDesignId: design.id, greetingLang: "en" }
      : { type: "design", designId: design.id, greetingLang: "en" };
    const png = await renderer.renderFront({
      format: "a6", orientation: "landscape", front, message: "", font: "print", purpose: "preview",
    });
    const thumbnail = await sharp(png).resize({ width: 720 }).png({ palette: true, effort: 8 }).toBuffer();
    await writeFile(path.join(output, `${design.id}.png`), thumbnail);
  }
  console.log(`Generated ${designs.length} thumbnails in ${output}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
