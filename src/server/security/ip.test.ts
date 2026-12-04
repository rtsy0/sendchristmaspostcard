import { afterEach, describe, expect, it, vi } from "vitest";
import { clientIp, ipHash } from "./ip";

const req = (headers: Record<string, string>) => new Request("https://sendchristmaspostcard.com/api/v1/quotes", { headers });

describe("clientIp", () => {
  it("takes the first x-forwarded-for hop", () => {
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1, 10.0.0.2" }))).toBe("203.0.113.7");
  });
  it("falls back to x-real-ip", () => {
    expect(clientIp(req({ "x-real-ip": "2001:db8::5" }))).toBe("2001:db8::5");
  });
  it("ignores garbage and returns 'unknown'", () => {
    expect(clientIp(req({ "x-forwarded-for": "<script>, 1.2.3.4" }))).toBe("unknown");
    expect(clientIp(req({}))).toBe("unknown");
  });
  it("strips an IPv4 port", () => {
    expect(clientIp(req({ "x-forwarded-for": "198.51.100.4:5555" }))).toBe("198.51.100.4");
  });
});

describe("ipHash", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is a stable salted sha256 hex", () => {
    vi.stubEnv("IP_HASH_SALT", "salt-a");
    const a = ipHash("203.0.113.7");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(ipHash("203.0.113.7")).toBe(a);
    expect(ipHash("203.0.113.8")).not.toBe(a);
    vi.stubEnv("IP_HASH_SALT", "salt-b");
    expect(ipHash("203.0.113.7")).not.toBe(a);
  });
  it("throws when the salt is missing", () => {
    vi.stubEnv("IP_HASH_SALT", "");
    expect(() => ipHash("203.0.113.7")).toThrow();
  });
});
