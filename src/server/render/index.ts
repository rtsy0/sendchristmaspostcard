/**
 * Card renderer: SVG composition + resvg rasterisation, fully in memory (works in Vercel Node functions).
 * Print files are full-bleed PNGs at profilePixelSize(); previews are trimmed PNGs ~1200 px on the long edge.
 */
import { renderAsync } from "@resvg/resvg-js";
import sharp from "sharp";
import { LOB_ARTWORK_MAX_BYTES, PRINT_PROFILES, frontProfileOf, printProfileFor, profilePixelSize, type Orientation, type PrintProfile } from "@/core/constants";
import { AppError, type RenderSpec, type Renderer } from "@/server/contracts";
import { getDesign } from "@/designs/registry";
import { canvas, greeting as greetingText, image, n, type Design } from "@/designs/kit";
import { FAMILY, fontFiles } from "./fonts";
import { backContent, backGeometry, layoutMessage } from "./layout";
import { blurredBackdrop, containPhoto, coverPhoto } from "./photo";
import { fittedText } from "./text";

export const PREVIEW_LONG_EDGE = 1200;
export const DEFAULT_FRAME_ID = "frame-evergreen";

interface Geometry {
  /** Full-bleed print size in px. */
  width: number;
  height: number;
  bleedPx: number;
}

function geometry(profile: PrintProfile, orientation: Orientation): Geometry {
  const { width, height } = profilePixelSize(profile, orientation);
  const s = PRINT_PROFILES[profile];
  return { width, height, bleedPx: (s.bleedMm / 25.4) * s.dpi };
}

/**
 * Wrap print-pixel content into the final SVG. Print: full bleed at exact print size.
 * Preview: viewBox cropped to the trim box, scaled to ~1200 px on the long edge, plus optional watermark.
 */
function compose(content: string, g: Geometry, spec: RenderSpec): string {
  if (spec.purpose === "print") {
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${g.width}" height="${g.height}" viewBox="0 0 ${g.width} ${g.height}">${content}</svg>`;
  }
  const tw = g.width - 2 * g.bleedPx;
  const th = g.height - 2 * g.bleedPx;
  const scale = PREVIEW_LONG_EDGE / Math.max(tw, th);
  const pw = Math.round(tw * scale);
  const ph = Math.round(th * scale);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${pw}" height="${ph}" viewBox="${n(g.bleedPx)} ${n(g.bleedPx)} ${n(tw)} ${n(th)}">${content}${
    spec.watermark === "TEST" ? watermark(g) : ""
  }</svg>`;
}

function watermark(g: Geometry): string {
  const size = Math.min(g.width, g.height) * 0.34;
  const angle = (-Math.atan2(g.height, g.width) * 180) / Math.PI;
  return `<g transform="translate(${n(g.width / 2)} ${n(g.height / 2)}) rotate(${n(angle)})" opacity="0.5">
    <text x="0" y="${n(size * 0.36)}" font-family="${FAMILY.interSemi}" font-size="${n(size)}" text-anchor="middle" letter-spacing="${n(size * 0.08)}" fill="none" stroke="#ffffff" stroke-width="${n(size * 0.04)}">TEST</text>
    <text x="0" y="${n(size * 0.36)}" font-family="${FAMILY.interSemi}" font-size="${n(size)}" text-anchor="middle" letter-spacing="${n(size * 0.08)}" fill="#d0021b" fill-opacity="0.55">TEST</text>
  </g>`;
}

/**
 * Print uses the requested profile. Previews keep print.one's geometry, but follow a print.one destination
 * variant (e.g. printone_a6_de) so the preview back shows the column that will actually be printed.
 */
function profileFor(spec: RenderSpec): PrintProfile {
  const standard = printProfileFor("printone", spec.format);
  if (spec.purpose === "print") return spec.printProfile ?? standard;
  return spec.printProfile && frontProfileOf(spec.printProfile) === standard ? spec.printProfile : standard;
}

async function rasterise(svg: string, printProfile?: PrintProfile): Promise<Buffer> {
  const out = await renderAsync(svg, {
    font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: FAMILY.inter },
    fitTo: { mode: "original" },
    imageRendering: 0,
    shapeRendering: 2,
    textRendering: 1,
  });
  const png = out.asPng();
  if (!printProfile) return png;

  const print = sharp(png).flatten({ background: "#ffffff" }).withDensity(PRINT_PROFILES[printProfile].dpi);
  const fullColor = await print.clone().png().toBuffer();
  if (printProfile === "lob_4x6" && fullColor.byteLength > LOB_ARTWORK_MAX_BYTES) {
    // At 1875 × 1275, an indexed PNG fits Lob's 5 MB limit while retaining the print geometry.
    return print.png({ palette: true, effort: 4 }).toBuffer();
  }
  return fullColor;
}

function resolveDesign(id: string, kind: Design["kind"]): Design {
  const d = getDesign(id);
  if (!d || d.kind !== kind) {
    throw new AppError("unknown_design", kind === "frame" ? "Unknown frame id." : "Unknown design id.", {
      status: 422,
      field: kind === "frame" ? "card.front.frameDesignId" : "card.front.designId",
      hint: "List the available ids with list_designs / GET /api/v1/designs.",
    });
  }
  return d;
}

async function frontContent(spec: RenderSpec, g: Geometry): Promise<string> {
  const f = spec.front;
  const base = { width: g.width, height: g.height, bleedPx: g.bleedPx, orientation: spec.orientation };
  if (f.type === "design") {
    const d = resolveDesign(f.designId, "design");
    return d.svg({ ...base, greetingLang: f.greetingLang ?? "en" });
  }
  if (f.fit === "frame") {
    const d = resolveDesign(f.frameDesignId ?? DEFAULT_FRAME_ID, "frame");
    const photo = await containPhoto(f.image, g.width, g.height);
    return d.svg({ ...base, greetingLang: f.greetingLang ?? "en", greeting: !!f.greetingLang, photo: { ...photo, fit: "frame" } });
  }
  return photoFill(spec, g);
}

/** fit=cover (smart centre crop) and fit=full (contained photo over a blurred, enlarged copy). */
async function photoFill(spec: RenderSpec, g: Geometry): Promise<string> {
  const f = spec.front;
  if (f.type !== "photo") throw new Error("unreachable");
  const c = canvas(g.width, g.height, g.bleedPx);
  const parts: string[] = [];
  if (f.fit === "cover") {
    const p = await coverPhoto(f.image, g.width, g.height);
    parts.push(image(p.dataUri, { x: 0, y: 0, w: c.W, h: c.H }));
  } else {
    const [bg, p] = await Promise.all([blurredBackdrop(f.image, g.width, g.height), containPhoto(f.image, g.width, g.height)]);
    parts.push(image(bg.dataUri, { x: -c.bleed, y: -c.bleed, w: c.W + 2 * c.bleed, h: c.H + 2 * c.bleed }));
    // Contained inside the trim box so nothing important is cut.
    const box = { x: c.bleed, y: c.bleed, w: c.W - 2 * c.bleed, h: c.H - 2 * c.bleed };
    const ar = p.width / p.height;
    let w = box.w;
    let h = w / ar;
    if (h > box.h) {
      h = box.h;
      w = h * ar;
    }
    parts.push(image(p.dataUri, { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }));
  }
  if (f.greetingLang) {
    const bandH = c.H * 0.26;
    parts.push(
      `<defs><linearGradient id="gband" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a16" stop-opacity="0"/><stop offset="1" stop-color="#0b1a16" stop-opacity="0.62"/></linearGradient></defs>`,
      `<rect x="0" y="${n(c.H - bandH)}" width="${n(c.W)}" height="${n(bandH)}" fill="url(#gband)"/>`,
      fittedText({
        family: FAMILY.frauncesItalic,
        text: greetingText(f.greetingLang, "short"),
        x: c.safe,
        y: c.H - c.safe - 120,
        width: c.W - 2 * c.safe,
        height: 120,
        maxSize: 120,
        maxLines: 1,
        fill: "#ffffff",
        valign: "bottom",
      }).svg,
    );
  }
  return `${c.open()}${parts.join("")}${c.close}`;
}

function accentFor(spec: RenderSpec): string {
  const f = spec.front;
  const id = f.type === "design" ? f.designId : (f.frameDesignId ?? DEFAULT_FRAME_ID);
  return getDesign(id)?.accent ?? "#1f5c4a";
}

export const renderer = {
  async renderFront(spec) {
    const profile = frontProfileOf(profileFor(spec));
    const g = geometry(profile, spec.orientation);
    const content = await frontContent(spec, g);
    return rasterise(compose(content, g, spec), spec.purpose === "print" ? profile : undefined);
  },

  async renderBack(spec) {
    // Backs are always landscape: `orientation` applies to the front only.
    const profile = profileFor(spec);
    const g = geometry(profile, "landscape");
    const back = backGeometry(profile);
    const layout = layoutMessage(spec, back.message);
    if (!layout.fits) {
      throw new AppError("message_too_long", "The message does not fit on the back of the card.", {
        status: 422,
        field: "card.message",
        hint: `Shorten the message (it needs ${layout.lines.length + layout.fromLines.length} lines, ${layout.maxLines} fit) or choose a more compact font.`,
      });
    }
    const { dpi } = PRINT_PROFILES[profile];
    const pxPerMm = dpi / 25.4;
    const inner = backContent({
      geometry: back,
      font: spec.font,
      layout,
      accent: accentFor(spec),
      recipient: spec.recipient,
      purpose: spec.purpose,
    });
    const content = `<g transform="scale(${pxPerMm.toFixed(6)})">${inner}</g>`;
    return rasterise(compose(content, g, spec), spec.purpose === "print" ? profile : undefined);
  },

  measureMessage(input) {
    const profile = input.printProfile ?? printProfileFor("printone", input.format);
    const l = layoutMessage(input, backGeometry(profile).message);
    return { fits: l.fits, lines: l.lines.length + l.fromLines.length, maxLines: l.maxLines, unsupportedChars: l.unsupported };
  },
} satisfies Renderer;
