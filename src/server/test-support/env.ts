/**
 * Test-only: load `.env.local` (if present) before server modules read env.
 * Import this first in integration tests. Never logs values.
 */
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(__dirname, "../../../.env.local");
if (fs.existsSync(file)) {
  try {
    process.loadEnvFile(file);
  } catch {
    // ignore malformed env file; integration tests skip on missing vars
  }
}

export const hasDb = Boolean(process.env.DATABASE_URL);
export const hasPrivateBlob = Boolean(process.env.PRIVATE_READ_WRITE_TOKEN);
