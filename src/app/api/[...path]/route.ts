import { AppError } from "@/server/contracts";
import { problem } from "@/server/http/problem";

/** Unknown API paths answer with problem+json (never an HTML page), so agents can recover. */
function notFound(request: Request) {
  const path = new URL(request.url).pathname;
  return problem(
    new AppError("validation_failed", `No API endpoint at ${request.method} ${path}.`, {
      status: 404,
      hint: "See /openapi.json for every endpoint, or /llms.txt for the 3-call happy path.",
      retryable: false,
    }),
  );
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
