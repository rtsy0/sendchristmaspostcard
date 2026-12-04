/**
 * Apply drizzle migrations (./drizzle) to DATABASE_URL.
 * Usage: npm run db:migrate   (reads .env.local when DATABASE_URL is not already set)
 */
import fs from "node:fs";
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

if (!process.env.DATABASE_URL && fs.existsSync(".env.local")) process.loadEnvFile(".env.local");

// Local development only (see src/server/test-support/env.ts).
if (process.env.NEON_LOCAL_FETCH_ENDPOINT) {
  const endpoint = process.env.NEON_LOCAL_FETCH_ENDPOINT;
  neonConfig.fetchEndpoint = () => endpoint;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const db = drizzle({ client: neon(url) });
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("migrations applied");
}

main().catch((err) => {
  console.error("migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
