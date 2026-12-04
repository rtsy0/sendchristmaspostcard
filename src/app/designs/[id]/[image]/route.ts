import { cacheLife } from "next/cache";
import { LANGS, type Lang } from "@/core/constants";
import { LangSchema } from "@/core/schemas";
import { designs, getDesign } from "@/designs/registry";
import { renderer } from "@/server/render";

export function generateStaticParams() {
  return designs.filter(({ kind }) => kind === "design").flatMap(({ id }) =>
    LANGS.filter((lang) => lang !== "en").map((lang) => ({ id, image: `${lang}.png` })),
  );
}

async function localizedThumbnail(id: string, greetingLang: Lang) {
  "use cache";
  cacheLife("max");
  const png = await renderer.renderFront({
    format: "a6",
    orientation: "landscape",
    front: { type: "design", designId: id, greetingLang },
    message: "",
    font: "print",
    purpose: "preview",
  });
  return new Uint8Array(png);
}

export async function GET(_request: Request, { params }: RouteContext<"/designs/[id]/[image]">) {
  const { id, image } = await params;
  const lang = LangSchema.safeParse(image.endsWith(".png") ? image.slice(0, -4) : undefined);
  if (!lang.success || lang.data === "en" || getDesign(id)?.kind !== "design") {
    return new Response(null, { status: 404 });
  }
  return new Response(await localizedThumbnail(id, lang.data), { headers: { "Content-Type": "image/png" } });
}
