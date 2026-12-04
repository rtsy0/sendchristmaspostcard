/** Test-only helpers: a scripted fetch double and tiny print-size PNGs. Not imported by runtime code. */
import sharp from "sharp";

export interface RecordedCall {
  method: string;
  url: URL;
  headers: Headers;
  body: unknown;
}

type Handler = (call: RecordedCall) => Response | Promise<Response>;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Route table keyed by "METHOD /path" (path without query). Unmatched routes fail the test loudly. */
export function fakeFetch(routes: Record<string, Handler>) {
  const calls: RecordedCall[] = [];
  const fn = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = (init.method ?? "GET").toUpperCase();
    let body: unknown = init.body;
    if (typeof init.body === "string") body = JSON.parse(init.body);
    const call: RecordedCall = { method, url, headers: new Headers(init.headers), body };
    calls.push(call);
    const key = `${method} ${url.pathname}`;
    const handler = routes[key] ?? Object.entries(routes).find(([k]) => matches(k, key))?.[1];
    if (!handler) throw new Error(`fakeFetch: no route for ${key}`);
    return handler(call);
  };
  return { fetch: fn as unknown as typeof fetch, calls };
}

/** Route keys may use `*` for one path segment, e.g. "GET /v2/orders/*". */
function matches(pattern: string, key: string): boolean {
  const re = new RegExp("^" + pattern.split("*").map(escapeRe).join("[^/]+") + "$");
  return re.test(key);
}
function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function png(width: number, height: number, color = { r: 200, g: 30, b: 40 }): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer();
}
