import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PreviewImage, nextPreviewState, retrySrc } from "./PreviewImage";

describe("nextPreviewState", () => {
  it("moves loading to loaded or error and back to loading on retry", () => {
    expect(nextPreviewState("loading", "load")).toBe("loaded");
    expect(nextPreviewState("loading", "error")).toBe("error");
    expect(nextPreviewState("error", "retry")).toBe("loading");
    expect(nextPreviewState("loaded", "error")).toBe("loaded");
  });
});

describe("retrySrc", () => {
  it("leaves the first attempt alone and busts the cache on retries", () => {
    expect(retrySrc("/api/v1/previews/a.png", 0)).toBe("/api/v1/previews/a.png");
    expect(retrySrc("/api/v1/previews/a.png", 2)).toBe("/api/v1/previews/a.png?retry=2");
  });
});

describe("PreviewImage first render", () => {
  const html = renderToStaticMarkup(createElement(PreviewImage, { src: "/api/v1/previews/a.png", alt: "Front preview", width: 1200, height: 850 }));

  it("shows a skeleton with a status message, never a bare box", () => {
    expect(html).toContain("Rendering preview…");
    expect(html).toContain('role="status"');
  });

  it("keeps the image in the DOM with its size, loaded eagerly", () => {
    expect(html).toContain('alt="Front preview"');
    expect(html).toContain('width="1200"');
    expect(html).toContain('height="850"');
    expect(html).toContain('loading="eager"');
  });

  it("has no retry button until an error", () => {
    expect(html).not.toContain("Retry");
  });
});
