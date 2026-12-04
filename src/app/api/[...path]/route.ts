import { AppError } from "@/server/contracts";
import { problem } from "@/server/http/problem";

/** Unknown API paths answer with problem+json (never an HTML page), so agents can recover. */
function notFound(_request: Request) {
  return problem(
    new AppError("validation_failed", "No API endpoint matches the request path.", {
      status: 404,
      field: "path",
      hint: "See /openapi.json for every endpoint, or /llms.txt for the 3-call happy path.",
      retryable: false,
    }),
  );
}

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
