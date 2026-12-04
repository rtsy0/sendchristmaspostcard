/**
 * Print artwork normalisation for print.one: exact canvas per product, sRGB, no alpha, small enough to be
 * served by our signed print-file route (Vercel caps a function response at about 4.5 MB).
 */
import sharp, { type Metadata } from "sharp";
import type { Format } from "@/core/constants";
import { AppError } from "@/server/contracts";
import type { PrintOneFormat } from "./printone-types";

/** print.one canvas per product, bleed (35 px = 3 mm) included. help.print.one/designs/specifications */
export const PRINTONE_CANVAS: Record<Format, { format: PrintOneFormat; width: number; height: number }> = {
  a6: { format: "POSTCARD_A6", width: 1819, height: 1311 },
  square: { format: "POSTCARD_SQ15", width: 1819, height: 1819 },
};

/** Largest file we serve: under Vercel's ~4.5 MB function response limit (print.one itself takes up to 10 MB). */
export const MAX_PRINT_FILE_BYTES = 4 * 1024 * 1024;
const PNG_SOFT_LIMIT_BYTES = MAX_PRINT_FILE_BYTES; // larger PNGs (photos) are sent as high-quality JPEG
const JPEG_QUALITIES = [92, 85, 78] as const;
const ASPECT_TOLERANCE = 0.02;

export interface Artwork {
  data: Buffer;
  ext: "png" | "jpg";
  contentType: string;
}

/** Normalise one of our print PNGs to print.one's exact canvas. Fronts may be rotated; backs never. */
export async function prepareArtwork(input: Buffer, format: Format, side: "front" | "back"): Promise<Artwork> {
  const canvas = PRINTONE_CANVAS[format];
  let meta: Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new AppError("fulfilment_error", `Print file (${side}) is not a readable image.`, { retryable: false });
  }
  let w = meta.width ?? 0;
  let h = meta.height ?? 0;
  const rotate = canvas.width > canvas.height && h > w;
  if (rotate && side === "back") {
    throw new AppError("fulfilment_error", "Print back must be landscape: print.one's address zone is on the right of a landscape back.", {
      retryable: false,
      details: { width: w, height: h },
    });
  }
  if (rotate) [w, h] = [h, w];
  const want = canvas.width / canvas.height;
  if (!w || !h || Math.abs(w / h - want) / want > ASPECT_TOLERANCE) {
    throw new AppError("fulfilment_error", `Print file (${side}) has the wrong aspect ratio for ${canvas.format}.`, {
      retryable: false,
      details: { width: w, height: h, expected: [canvas.width, canvas.height] },
    });
  }

  const exact = !rotate && w === canvas.width && h === canvas.height && meta.format === "png" && !meta.hasAlpha;
  if (exact && input.length <= PNG_SOFT_LIMIT_BYTES) return { data: input, ext: "png", contentType: "image/png" };

  let img = sharp(input);
  if (rotate) img = img.rotate(90);
  img = img
    .resize(canvas.width, canvas.height, { fit: "fill" })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb");
  const pngOut = await img.clone().png({ compressionLevel: 9 }).toBuffer();
  if (pngOut.length <= PNG_SOFT_LIMIT_BYTES) return { data: pngOut, ext: "png", contentType: "image/png" };
  for (const quality of JPEG_QUALITIES) {
    const jpgOut = await img.clone().jpeg({ quality, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
    if (jpgOut.length <= MAX_PRINT_FILE_BYTES) return { data: jpgOut, ext: "jpg", contentType: "image/jpeg" };
  }
  throw new AppError("fulfilment_error", `Print file (${side}) exceeds the 4 MB print-file limit even as JPEG.`, { retryable: false });
}

