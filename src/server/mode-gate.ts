import type { Mode } from "@/core/constants";
import { TEST_MODE_HINT, TEST_MODE_UNAVAILABLE, testModeAllowed } from "@/core/test-mode";
import { AppError } from "@/server/contracts";

/** The one server-side gate for mode "test": refused on production, allowed on development and previews. */
export function ensureTestModeAllowed(mode: Mode): void {
  if (mode === "test" && !testModeAllowed(process.env.VERCEL_ENV)) {
    throw new AppError("validation_failed", TEST_MODE_UNAVAILABLE, { status: 400, field: "mode", hint: TEST_MODE_HINT });
  }
}
