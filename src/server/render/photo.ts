/** Photo preparation with sharp: EXIF rotation, sizing, smart crop and blurred backdrops, as JPEG data URIs. */
import sharp, { type Sharp } from "sharp";
import { AppError } from "@/server/contracts";

export interface PreparedPhoto {
  dataUri: string;
  width: number;
  height: number;
}

const uri = (buf: Buffer) => `data:image/jpeg;base64,${buf.toString("base64")}`;

async function oriented(image: Buffer): Promise<Sharp> {
  try {
    const s = sharp(image, { failOn: "error" }).rotate();
    await s.clone().metadata();
    return s;
  } catch {
    throw new AppError("upload_unsupported_type", "The photo could not be decoded.", { status: 422 });
  }
}

/** Downscale so the photo is no larger than needed for a `maxW`×`maxH` slot; never upscales. */
export async function containPhoto(image: Buffer, maxW: number, maxH: number): Promise<PreparedPhoto> {
  const s = await oriented(image);
  const { data, info } = await s
    .resize(Math.ceil(maxW), Math.ceil(maxH), { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { dataUri: uri(data), width: info.width, height: info.height };
}

/** Fill exactly width×height with a centered crop. */
export async function coverPhoto(image: Buffer, width: number, height: number): Promise<PreparedPhoto> {
  const s = await oriented(image);
  const data = await s
    .resize(width, height, { fit: "cover", position: "centre" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  return { dataUri: uri(data), width, height };
}

/** A small, heavily blurred and slightly darkened cover-crop, stretched behind a contained photo. */
export async function blurredBackdrop(image: Buffer, width: number, height: number): Promise<PreparedPhoto> {
  const s = await oriented(image);
  const scale = 160 / Math.max(width, height);
  const w = Math.max(8, Math.round(width * scale));
  const h = Math.max(8, Math.round(height * scale));
  const data = await s
    .resize(w, h, { fit: "cover" })
    .flatten({ background: "#ffffff" })
    .blur(6)
    .modulate({ brightness: 0.82, saturation: 1.05 })
    .jpeg({ quality: 85 })
    .toBuffer();
  return { dataUri: uri(data), width: w, height: h };
}
