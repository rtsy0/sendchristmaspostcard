import type { ZodIssue } from "zod";
import { LIMITS } from "@/core/constants";
import { AddressSchema, FORMAT_ONLY_A6 } from "@/core/schemas";
import { AppError } from "@/server/contracts";

export function missingOrder() {
  return new AppError("order_not_found", "Order reference not found.", {
    status: 404, field: "ref", hint: "Use the exact order.ref returned by prepare_postcard.",
  });
}

export function inputError(issue?: ZodIssue, message = "Invalid order input.") {
  const field = issue?.path.join(".");
  if (field === "mode") {
    const guidance = 'Set mode to "test" (free sandbox, never printed) or "live".';
    return new AppError("validation_failed", guidance, { status: 400, field, hint: guidance });
  }
  if (field === "ref") return missingOrder();
  if (field && /(^|\.)format$/.test(field) && issue?.code === "invalid_value") {
    return new AppError("validation_failed", FORMAT_ONLY_A6, {
      status: 400, field, hint: 'Omit format or set it to "a6". Use orientation ("landscape" or "portrait") to turn the card.',
    });
  }
  if (issue?.code === "too_big" && issue.origin === "string" && field && /^(card|recipients\.\d+)\.message$/.test(field)) {
    return new AppError("message_too_long", `The message exceeds ${LIMITS.maxMessageChars} characters.`, {
      status: 422, field, hint: `Shorten ${field} to ${LIMITS.maxMessageChars} characters or fewer`,
    });
  }
  return new AppError("validation_failed", message, { status: 400, field });
}

export function publicError(error: unknown) {
  const app = error instanceof AppError ? error : new AppError("internal_error", "The request could not be completed.");
  const status = app.opts.status ?? 500;
  const details = {
    code: app.code, message: app.message, field: app.opts.field, hint: app.opts.hint,
    retryable: app.opts.retryable ?? status >= 500,
  };
  return { status, details };
}

const ADDRESS_CONTROL = /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u;

export function addressLineError(input: unknown) {
  if (!input || typeof input !== "object" || !("recipients" in input) || !Array.isArray(input.recipients)) return;
  for (const [index, recipient] of input.recipients.slice(0, LIMITS.maxRecipients).entries()) {
    if (!recipient || typeof recipient !== "object" || !("address" in recipient)) continue;
    const address = recipient.address as Record<string, unknown> | null;
    for (const field of Object.keys(AddressSchema.shape)) {
      const value = address?.[field];
      if (typeof value === "string" && ADDRESS_CONTROL.test(value)) {
        return new AppError("validation_failed", "Address fields must be a single line without control characters.", {
          status: 400, field: `recipients.${index}.address.${field}`, hint: "Use a single line of text in each address field.",
        });
      }
    }
  }
}
