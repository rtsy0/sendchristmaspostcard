/**
 * Client IP extraction and salted hashing. Raw IPs are never stored; only `ipHash`.
 * On Vercel, `x-forwarded-for` / `x-real-ip` are set by the edge (client values are overwritten).
 */
import { createHmac } from "node:crypto";
import net from "node:net";

function normalize(candidate: string | null | undefined): string | null {
  if (!candidate) return null;
  let v = candidate.trim();
  if (v.startsWith("[") && v.includes("]")) v = v.slice(1, v.indexOf("]")); // [v6]:port
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(v)) v = v.slice(0, v.lastIndexOf(":")); // v4:port
  return net.isIP(v) ? v.toLowerCase() : null;
}

/** First x-forwarded-for hop, else x-real-ip, else "unknown". */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = normalize(xff.split(",")[0]);
    return first ?? "unknown";
  }
  return normalize(req.headers.get("x-real-ip")) ?? "unknown";
}

/** HMAC-SHA256(IP_HASH_SALT, ip) as hex. Throws if the salt is not configured. */
export function ipHash(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error("IP_HASH_SALT is not configured");
  return createHmac("sha256", salt).update(ip).digest("hex");
}
