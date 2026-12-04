/**
 * Drizzle over Neon's HTTP driver (stateless, one round-trip per query; good for serverless).
 * NOTE: neon-http has no interactive transactions. Use single statements, `ON CONFLICT`,
 * conditional `UPDATE ... WHERE status = ...`, or `db.batch([...])` (atomic, non-interactive).
 *
 * The connection is created lazily on first use, so importing this module never needs env.
 */
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Db = NeonHttpDatabase<typeof schema>;

let instance: Db | null = null;

export function getDb(): Db {
  if (!instance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not configured");
    const localProxy = process.env.NEON_LOCAL_FETCH_ENDPOINT;
    if (localProxy) {
      const endpoint = new URL(localProxy);
      if (endpoint.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname)) {
        throw new Error("The local Neon proxy must use a loopback HTTP address");
      }
      neonConfig.fetchEndpoint = () => endpoint.href;
    }
    instance = drizzle({ client: neon(url), schema });
  }
  return instance;
}

/** Lazy proxy: `db.select()...` works like a normal drizzle instance. */
export const db: Db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export { schema };
