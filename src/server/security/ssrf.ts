/**
 * SSRF-safe image fetch for upload-by-URL.
 *
 * Guards (every hop, including redirects):
 *  - https only, default port only, no credentials in the URL
 *    (http://localhost is allowed only when NODE_ENV=test AND the caller opts in)
 *  - DNS-resolve first; reject if ANY address is not public unicast
 *    (private, loopback, link-local, CGNAT, multicast, metadata, reserved, NAT64/6to4)
 *  - connect to the validated IP (pinned via a custom lookup), so DNS rebinding cannot swap it
 *  - manual redirects (max 3), each re-checked from scratch
 *  - one overall timeout (default 10 s); abort as soon as the body exceeds the size cap
 */
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { LIMITS } from "@/core/constants";
import { AppError } from "@/server/contracts";

export type Resolver = (hostname: string) => Promise<string[]>;

/** Low-level transport: performs ONE GET to `url`, connecting only to `ip`. Injected in tests. */
export type Transport = (url: URL, ip: string, signal: AbortSignal) => Promise<http.IncomingMessage>;

export interface SafeFetchOptions {
  resolve?: Resolver;
  transport?: Transport;
  /** Permit http://localhost (loopback) in NODE_ENV=test with an injected resolver. */
  allowLocalhostHttp?: boolean;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_REDIRECTS = 3;
const USER_AGENT = "SendChristmasPostcard-ImageFetcher/1.0 (+https://sendchristmaspostcard.com/agents)";

/* ------------------------------------------------------------------ IP classification */

const blockedV4 = new net.BlockList();
for (const [net4, prefix] of [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // CGNAT (also Alibaba metadata 100.100.100.200)
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local (cloud metadata 169.254.169.254)
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.31.196.0", 24], // AS112
  ["192.52.193.0", 24], // AMT
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["192.175.48.0", 24], // AS112
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  blockedV4.addSubnet(net4, prefix, "ipv4");
}

/** IPv6: only global unicast 2000::/3 is acceptable, minus these. */
const globalV6 = new net.BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new net.BlockList();
for (const [net6, prefix] of [
  ["2001::", 23], // IETF protocol assignments (Teredo 2001::/32, ORCHID, ...)
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4 (embeds arbitrary IPv4)
  ["3fff::", 20], // documentation (RFC 9637)
] as const) {
  blockedV6.addSubnet(net6, prefix, "ipv6");
}

/** True only for globally routable unicast addresses. Anything unparseable is false. */
export function isPublicIp(ip: string): boolean {
  const bare = ip.startsWith("[") && ip.endsWith("]") ? ip.slice(1, -1) : ip;
  const family = net.isIP(bare);
  if (family === 4) return !blockedV4.check(bare, "ipv4");
  if (family === 6) {
    // Rejects ::, ::1, ::ffff:0:0/96 (IPv4-mapped), 64:ff9b::/96 (NAT64), fc00::/7, fe80::/10, ff00::/8, ...
    return globalV6.check(bare, "ipv6") && !blockedV6.check(bare, "ipv6");
  }
  return false;
}

/* ------------------------------------------------------------------ defaults */

const systemResolver: Resolver = async (hostname) => {
  const addrs = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return addrs.map((a) => a.address);
};

const nodeTransport: Transport = (url, ip, signal) =>
  new Promise((resolve, reject) => {
    const isHttps = url.protocol === "https:";
    const hostname = stripBrackets(url.hostname);
    const family = net.isIP(ip);
    // Pinned lookup: the socket can only ever connect to the validated IP.
    const lookup = ((_host: string, options: { all?: boolean } | number, cb: (...args: unknown[]) => void) => {
      if (typeof options === "object" && options?.all) cb(null, [{ address: ip, family }]);
      else cb(null, ip, family);
    }) as unknown as net.LookupFunction;
    const reqOpts: https.RequestOptions = {
      protocol: url.protocol,
      host: hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: {
        host: url.host,
        "user-agent": USER_AGENT,
        accept: "image/jpeg,image/png,image/webp,image/heic,image/heif;q=0.9,*/*;q=0.1",
        "accept-encoding": "identity",
      },
      lookup,
      agent: false,
      signal,
    };
    if (isHttps && net.isIP(hostname) === 0) reqOpts.servername = hostname;
    const req = (isHttps ? https : http).request(reqOpts, resolve);
    req.on("error", reject);
    req.end();
  });

/* ------------------------------------------------------------------ fetch */

function fail(message: string, hint?: string): AppError {
  return new AppError("upload_fetch_failed", message, {
    status: 422,
    field: "source.url",
    hint: hint ?? "Use a public https:// image URL, or send the image as base64.",
  });
}

function tooLarge(maxBytes: number): AppError {
  return fail(
    `The image at the URL is larger than ${Math.floor(maxBytes / 1024 / 1024)} MB.`,
    "Resize or compress the image (JPEG, under 15 MB) and try again.",
  );
}

function stripBrackets(host: string): string {
  return host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
}

/** Internal-only names, rejected before DNS (defence in depth on top of the IP checks). */
const BLOCKED_HOST_RE = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home\.arpa|corp)$|^metadata(\.|$)/;

function localhostAllowed(opts: SafeFetchOptions): boolean {
  return opts.allowLocalhostHttp === true && Boolean(opts.resolve) && process.env.NODE_ENV === "test";
}

/** Validate one hop's URL and return the pinned IP to connect to. Never connects. */
async function vetHop(url: URL, opts: SafeFetchOptions, resolve: Resolver): Promise<string> {
  const hostname = stripBrackets(url.hostname.toLowerCase()).replace(/\.$/, "");
  const isLocalTest = localhostAllowed(opts) && url.protocol === "http:" && hostname === "localhost";

  if (url.protocol !== "https:" && !isLocalTest) throw fail("Only https:// image URLs are accepted.");
  if (url.username || url.password) throw fail("URLs with embedded credentials are not accepted.");
  if (!isLocalTest && url.port !== "" && url.port !== "443") throw fail("Only the default https port (443) is accepted.");
  if (!hostname) throw fail("The URL has no host.");
  if (!isLocalTest && BLOCKED_HOST_RE.test(hostname)) throw fail("The URL points at an internal host name.");

  if (net.isIP(hostname)) {
    if (!isPublicIp(hostname)) throw fail("The URL points at a private or reserved address.");
    return hostname;
  }

  let addrs: string[];
  try {
    addrs = await resolve(hostname);
  } catch {
    throw fail("The image host could not be resolved.");
  }
  if (addrs.length === 0) throw fail("The image host could not be resolved.");

  if (isLocalTest) {
    const loop = addrs.find((a) => a === "127.0.0.1" || a === "::1");
    if (!loop) throw fail("localhost did not resolve to loopback.");
    return loop;
  }
  // Reject if ANY record is non-public: avoids round-robin tricks.
  if (addrs.some((a) => !isPublicIp(a))) throw fail("The image host resolves to a private or reserved address.");
  return addrs[0]!;
}

async function readCapped(res: http.IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res) {
    const buf = chunk as Buffer;
    total += buf.length;
    if (total > maxBytes) {
      res.destroy();
      throw tooLarge(maxBytes);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks, total);
}

/**
 * Fetch an image by URL with SSRF protection.
 * Throws `upload_fetch_failed` if the request, response or body fails a fetch guard.
 */
export async function safeFetchImage(
  rawUrl: string,
  opts: SafeFetchOptions = {},
): Promise<{ data: Buffer; contentType: string }> {
  const resolve = opts.resolve ?? systemResolver;
  const transport = opts.transport ?? nodeTransport;
  const maxBytes = opts.maxBytes ?? LIMITS.maxUploadBytes;
  const maxRedirects = opts.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const controller = new AbortController();
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw fail("The image URL is not valid.");
  }

  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const dnsDeadline = new Promise<never>((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(fail("Timed out fetching the image.")), { once: true });
  });

  try {
    for (let hop = 0; ; hop++) {
      // The OS DNS lookup does not accept an AbortSignal.
      const ip = await Promise.race([vetHop(url, opts, resolve), dnsDeadline]);
      if (controller.signal.aborted) throw fail("Timed out fetching the image.");

      let res: http.IncomingMessage;
      try {
        res = await transport(url, ip, controller.signal);
      } catch (e) {
        if (e instanceof AppError) throw e;
        throw fail(controller.signal.aborted ? "Timed out fetching the image." : "Could not connect to the image host.");
      }

      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.destroy();
        if (hop >= maxRedirects) throw fail("Too many redirects.");
        try {
          url = new URL(res.headers.location, url);
        } catch {
          throw fail("The image host sent an invalid redirect.");
        }
        continue;
      }
      if (status < 200 || status >= 300) {
        res.destroy();
        throw fail(`The image host answered HTTP ${status}.`);
      }

      const declared = Number(res.headers["content-length"]);
      if (Number.isFinite(declared) && declared > maxBytes) {
        res.destroy();
        throw tooLarge(maxBytes);
      }

      let data: Buffer;
      try {
        data = await readCapped(res, maxBytes);
      } catch (e) {
        if (e instanceof AppError) throw e;
        throw fail(controller.signal.aborted ? "Timed out fetching the image." : "The image download was interrupted.");
      }
      const contentType = String(res.headers["content-type"] ?? "application/octet-stream")
        .split(";")[0]!
        .trim()
        .toLowerCase();
      return { data, contentType };
    }
  } finally {
    clearTimeout(timer);
  }
}
