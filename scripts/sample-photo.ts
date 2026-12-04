/** A synthetic "holiday lights bokeh" photo used for frame thumbnails and the design contact sheet. */
import sharp from "sharp";

export async function samplePhoto(width = 1600, height = 1200): Promise<Buffer> {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const colours = ["#ffcf7a", "#ffb35c", "#ff8a5c", "#fff1c9", "#9fd3ff", "#ffd98f"];
  const dots: string[] = [];
  for (let i = 0; i < 70; i++) {
    const r = (0.02 + rand() * 0.07) * Math.max(width, height);
    dots.push(
      `<circle cx="${rand() * width}" cy="${rand() * height}" r="${r}" fill="${colours[i % colours.length]}" fill-opacity="${0.25 + rand() * 0.5}"/>`,
    );
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><radialGradient id="g" cx="0.5" cy="0.55" r="0.8"><stop offset="0" stop-color="#5a3320"/><stop offset="1" stop-color="#1a0f12"/></radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${dots.join("")}</svg>`;
  return sharp(Buffer.from(svg)).blur(Math.max(width, height) / 160).jpeg({ quality: 88 }).toBuffer();
}
