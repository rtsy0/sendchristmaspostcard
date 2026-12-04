import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/contracts";
import { isPublicIp, safeFetchImage, type Resolver } from "./ssrf";

async function expectCode(p: Promise<unknown>, code: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
}

/** A transport that must never be reached in attack cases. */
function forbiddenTransport() {
  return vi.fn(() => {
    throw new Error("transport must not be called");
  });
}

describe("isPublicIp", () => {
  it.each([
    "127.0.0.1",
    "10.0.0.1",
    "172.16.5.4",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "100.100.100.200",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "198.18.0.1",
    "::1",
    "::",
    "fe80::1",
    "fd00:ec2::254",
    "fc00::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "2002:a00:1::",
    "2001:db8::1",
    "not-an-ip",
  ])("rejects %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });

  it.each(["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111", "2a00:1450:4001:82a::200e"])("accepts %s", (ip) => {
    expect(isPublicIp(ip)).toBe(true);
  });
});

describe("safeFetchImage: rejects without connecting", () => {
  const cases: Array<[string, string]> = [
    ["metadata IPv4", "https://169.254.169.254/latest/meta-data/"],
    ["private 10/8", "https://10.0.0.1/a.jpg"],
    ["IPv6 loopback", "https://[::1]/a.jpg"],
    ["hex-short loopback", "https://0x7f.1/a.jpg"],
    ["decimal loopback", "https://2130706433/a.jpg"],
    ["IPv4-mapped IPv6", "https://[::ffff:169.254.169.254]/a.jpg"],
    ["localhost over https", "https://localhost/a.jpg"],
    ["plain http", "http://example.com/a.jpg"],
    ["file scheme", "file:///etc/passwd"],
    ["credentials in URL", "https://user:pass@example.com/a.jpg"],
    ["non-default port", "https://example.com:8443/a.jpg"],
  ];

  it.each(cases)("%s", async (_label, url) => {
    const transport = forbiddenTransport();
    const resolve: Resolver = vi.fn(async () => ["93.184.216.34"]);
    await expectCode(safeFetchImage(url, { resolve, transport }), "upload_fetch_failed");
    expect(transport).not.toHaveBeenCalled();
  });

  it("a DNS name resolving to 192.168.1.1", async () => {
    const transport = forbiddenTransport();
    const resolve: Resolver = vi.fn(async () => ["192.168.1.1"]);
    await expectCode(safeFetchImage("https://intranet.example/photo.jpg", { resolve, transport }), "upload_fetch_failed");
    expect(resolve).toHaveBeenCalledWith("intranet.example");
    expect(transport).not.toHaveBeenCalled();
  });

  it("a DNS name with mixed public and private records", async () => {
    const transport = forbiddenTransport();
    const resolve: Resolver = async () => ["93.184.216.34", "10.1.2.3"];
    await expectCode(safeFetchImage("https://mixed.example/photo.jpg", { resolve, transport }), "upload_fetch_failed");
    expect(transport).not.toHaveBeenCalled();
  });

  it("a DNS name that does not resolve", async () => {
    const transport = forbiddenTransport();
    const resolve: Resolver = async () => {
      throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    };
    await expectCode(safeFetchImage("https://nope.example/photo.jpg", { resolve, transport }), "upload_fetch_failed");
    expect(transport).not.toHaveBeenCalled();
  });

  it("localhost http is refused unless explicitly allowed in tests", async () => {
    const transport = forbiddenTransport();
    await expectCode(safeFetchImage("http://localhost:1/a.jpg", { transport }), "upload_fetch_failed");
    expect(transport).not.toHaveBeenCalled();
  });

  it("localhost http requires an injected resolver even when enabled for tests", async () => {
    const transport = forbiddenTransport();
    await expectCode(safeFetchImage("http://localhost:1/a.jpg", { allowLocalhostHttp: true, transport }), "upload_fetch_failed");
    expect(transport).not.toHaveBeenCalled();
  });

  it("times out while resolving DNS without opening a connection", async () => {
    const transport = forbiddenTransport();
    const resolve: Resolver = () => new Promise(() => {});
    vi.useFakeTimers();
    try {
      const failed = vi.fn();
      const result = safeFetchImage("https://photos.example/card.jpg", { resolve, transport, timeoutMs: 10 }).catch(failed);
      await vi.advanceTimersByTimeAsync(10);
      expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: "upload_fetch_failed" }));
      expect(transport).not.toHaveBeenCalled();
      await result;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("safeFetchImage: live local server (http://localhost allowed in tests)", () => {
  let server: http.Server;
  let base: string;
  const hits: string[] = [];
  const hostHeaders: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url ?? "");
      hostHeaders.push(req.headers.host ?? "");
      const url = req.url ?? "/";
      if (url === "/ok.jpg") {
        res.writeHead(200, { "content-type": "image/jpeg" });
        res.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
      } else if (url === "/redirect-private") {
        res.writeHead(302, { location: "http://10.0.0.1/a.jpg" });
        res.end();
      } else if (url === "/redirect-private-https") {
        res.writeHead(301, { location: "https://169.254.169.254/latest/meta-data/" });
        res.end();
      } else if (url === "/redirect-dns-private") {
        res.writeHead(307, { location: "https://evil.example/a.jpg" });
        res.end();
      } else if (url === "/redirect-ok") {
        res.writeHead(302, { location: "/ok.jpg" });
        res.end();
      } else if (url.startsWith("/loop")) {
        const n = Number(url.slice(5) || "0");
        res.writeHead(302, { location: `/loop${n + 1}` });
        res.end();
      } else if (url === "/big-declared") {
        res.writeHead(200, { "content-type": "image/jpeg", "content-length": String(16 * 1024 * 1024) });
        res.write(Buffer.alloc(1024));
        // never finish; client must abort on the header
      } else if (url === "/big-stream") {
        res.writeHead(200, { "content-type": "image/jpeg" }); // chunked, no length
        const chunk = Buffer.alloc(1024 * 1024, 0xaa);
        let sent = 0;
        const pump = () => {
          while (sent < 20) {
            sent++;
            if (!res.write(chunk)) {
              res.once("drain", pump);
              return;
            }
          }
          res.end();
        };
        pump();
      } else if (url === "/slow") {
        // never respond
      } else if (url === "/404") {
        res.writeHead(404);
        res.end("nope");
      } else {
        res.writeHead(500);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  });

  const resolve: Resolver = async (host) => {
    if (host === "localhost") return ["127.0.0.1"];
    if (host === "evil.example") return ["192.168.1.1"];
    return ["93.184.216.34"];
  };
  const opts = { resolve, allowLocalhostHttp: true };

  it("fetches an image and pins the connection to the resolved IP", async () => {
    const spy = vi.fn(resolve);
    const out = await safeFetchImage(`${base}/ok.jpg`, { ...opts, resolve: spy });
    expect(out.contentType).toBe("image/jpeg");
    expect(out.data.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(hostHeaders.at(-1)).toMatch(/^localhost:\d+$/);
  });

  it("follows a same-origin redirect", async () => {
    const out = await safeFetchImage(`${base}/redirect-ok`, opts);
    expect(out.data.length).toBe(7);
  });

  it("rejects a redirect to a private IP literal (http)", async () => {
    await expectCode(safeFetchImage(`${base}/redirect-private`, opts), "upload_fetch_failed");
  });

  it("rejects a redirect to the metadata IP (https)", async () => {
    await expectCode(safeFetchImage(`${base}/redirect-private-https`, opts), "upload_fetch_failed");
  });

  it("rejects a redirect to a name resolving to a private IP", async () => {
    await expectCode(safeFetchImage(`${base}/redirect-dns-private`, opts), "upload_fetch_failed");
  });

  it("stops after 3 redirects", async () => {
    await expectCode(safeFetchImage(`${base}/loop0`, opts), "upload_fetch_failed");
    expect(hits.filter((h) => h.startsWith("/loop")).length).toBe(4);
  });

  it("rejects a declared oversize body", async () => {
    await expectCode(safeFetchImage(`${base}/big-declared`, opts), "upload_fetch_failed");
  });

  it("aborts an oversize chunked stream", async () => {
    await expectCode(safeFetchImage(`${base}/big-stream`, opts), "upload_fetch_failed");
  });

  it("times out", async () => {
    await expectCode(safeFetchImage(`${base}/slow`, { ...opts, timeoutMs: 300 }), "upload_fetch_failed");
  });

  it("fails on non-2xx", async () => {
    await expectCode(safeFetchImage(`${base}/404`, opts), "upload_fetch_failed");
  });

  it("allowLocalhostHttp is ignored outside NODE_ENV=test", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      await expectCode(safeFetchImage(`${base}/ok.jpg`, opts), "upload_fetch_failed");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
