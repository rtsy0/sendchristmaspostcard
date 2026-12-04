import { createHash, timingSafeEqual } from "node:crypto";

export function isAdmin(headers: Headers): boolean {
  const token = process.env.ADMIN_TOKEN;
  const auth = headers.get("authorization");
  if (!token || !auth?.startsWith("Basic ")) return false;
  const encoded = auth.slice(6);
  if (encoded.length > 4096 || !/^[a-z0-9+/]+={0,2}$/i.test(encoded)) return false;
  const decoded = Buffer.from(encoded, "base64").toString("utf8");
  const delimiter = decoded.indexOf(":");
  if (delimiter < 0) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(decoded.slice(delimiter + 1)), digest(token));
}
