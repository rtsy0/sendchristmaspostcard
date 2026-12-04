import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PHOTO_SIZE_HINT } from "@/core/photo-size";
import { designs } from "@/designs/registry";
import { prepareOrder } from "@/server/orders/service";
import { prepareFromForm } from "./actions";
import CreatePage from "./page";

vi.mock("next/headers", () => ({
  headers: () => new Headers(),
  cookies: () => ({ set: vi.fn() }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(),
}));
vi.mock("@/server/http/web-context", () => ({ webContext: vi.fn(async () => ({ surface: "web" })) }));
vi.mock("@/server/uploads/service", () => ({ createUpload: vi.fn() }));
vi.mock("@/server/orders/service", () => ({ prepareOrder: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

/** Submits the form as the browser would (the design greeting select is always posted) and returns the front sent to the order service. */
async function submittedFront(fields: Record<string, string>) {
  vi.stubEnv("VERCEL_ENV", "preview");
  const form = new FormData();
  for (const [name, value] of Object.entries({ mode: "test", designId: "gilded-greeting", greetingLang: "pl", ...fields })) form.set(name, value);
  vi.mocked(prepareOrder).mockRejectedValueOnce(new Error("stop after preparation"));
  await prepareFromForm({}, form);
  return (vi.mocked(prepareOrder).mock.calls[0][0] as { card: { front: unknown } }).card.front;
}

describe("website photo front", () => {
  const photo = { frontType: "photo", photoUploadId: "up_fixture" };

  it("is a plain photo filling the card, with no caption, unless the visitor asks for one", async () => {
    const front = await submittedFront({ ...photo, frameDesignId: "", photoFit: "cover" });
    expect(front).toEqual({ type: "photo", uploadId: "up_fixture", fit: "cover" });
    expect(front).not.toHaveProperty("greetingLang");
  });

  it("defaults to cover when the browser sends no fit", async () => {
    expect(await submittedFront(photo)).toEqual({ type: "photo", uploadId: "up_fixture", fit: "cover" });
  });

  it("keeps the whole photo when the visitor chooses to fit it", async () => {
    expect(await submittedFront({ ...photo, photoFit: "full" })).toEqual({ type: "photo", uploadId: "up_fixture", fit: "full" });
  });

  it("adds the caption in the chosen language only when the greeting box is checked", async () => {
    expect(await submittedFront({ ...photo, photoGreetingLang: "de" })).not.toHaveProperty("greetingLang");
    vi.mocked(prepareOrder).mockClear();
    expect(await submittedFront({ ...photo, photoGreeting: "on", photoGreetingLang: "de" }))
      .toEqual({ type: "photo", uploadId: "up_fixture", fit: "cover", greetingLang: "de" });
  });

  it("uses the frame fit when a frame template is chosen", async () => {
    expect(await submittedFront({ ...photo, frameDesignId: "frame-lights", photoFit: "full", photoGreeting: "on", photoGreetingLang: "sv" }))
      .toEqual({ type: "photo", uploadId: "up_fixture", fit: "frame", frameDesignId: "frame-lights", greetingLang: "sv" });
  });

  it("leaves design fronts and their greeting language as they were", async () => {
    expect(await submittedFront({ frontType: "design", photoGreeting: "on", photoGreetingLang: "de" }))
      .toEqual({ type: "design", designId: "gilded-greeting", greetingLang: "pl" });
  });
});

describe("card front fieldset", () => {
  async function html() {
    vi.stubEnv("VERCEL_ENV", "preview");
    return renderToStaticMarkup(await CreatePage({ params: Promise.resolve({}), searchParams: Promise.resolve({ lang: "pl" }) }));
  }
  const select = (markup: string, name: string) => markup.match(new RegExp(`<select[^>]*name="${name}"[^>]*>(.*?)</select>`))?.[1] ?? "";

  it("offers No frame first and preselected, then the frame templates", async () => {
    const options = [...select(await html(), "frameDesignId").matchAll(/<option([^>]*)>([^<]*)<\/option>/g)];
    const frames = designs.filter(({ kind }) => kind === "frame").map(({ name }) => name);
    expect(frames).toHaveLength(3);
    expect(options.map(([, , label]) => label)).toEqual(["No frame", ...frames]);
    expect(options[0][1]).toMatch(/value=""/);
    expect(options[0][1]).toMatch(/selected/);
  });

  it("defaults the photo fit to filling the card", async () => {
    expect(select(await html(), "photoFit")).toMatch(/<option value="cover" selected="">Fill the card<\/option>/);
  });

  it("keeps the photo caption off by default behind an Add a greeting checkbox", async () => {
    const markup = await html();
    const checkbox = markup.match(/<input[^>]*name="photoGreeting"[^>]*>/)?.[0];
    expect(checkbox).toMatch(/type="checkbox"/);
    expect(checkbox).not.toMatch(/checked/);
    expect(markup).toMatch(/<label[^>]*for="photoGreeting"[^>]*>.*Add a greeting/);
    expect(select(markup, "photoGreetingLang")).toMatch(/<option value="pl" selected="">/);
  });

  it("keeps the design greeting language select", async () => {
    expect(select(await html(), "greetingLang")).toMatch(/<option value="pl" selected="">/);
  });

  it("states the ideal photo size under the upload control", async () => {
    expect(await html()).toContain(PHOTO_SIZE_HINT);
  });
});
