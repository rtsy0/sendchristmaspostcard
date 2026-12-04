import { pageMarkdown, type MarkdownPage } from "./content";
import { publicUrl } from "./site";

export function textResponse(body: string | null, mediaType = "text/plain", init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", `${mediaType}; charset=utf-8`);
  return new Response(body, { ...init, headers });
}

export function markdownResponse(path: MarkdownPage, head = false) {
  return textResponse(head ? null : pageMarkdown(path), "text/markdown", {
    headers: {
      Vary: "Accept, User-Agent",
      Link: `<${publicUrl(path)}>; rel="canonical"`,
    },
  });
}
