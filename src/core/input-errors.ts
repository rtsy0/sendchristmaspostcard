import type { ZodIssue } from "zod";
import { LIMITS } from "@/core/constants";
import { addressRequirements, assertShippable } from "@/core/countries";
import { AddressSchema, FORMAT_ONLY_A6 } from "@/core/schemas";
import { testModeAllowed } from "@/core/test-mode";
import { AppError } from "@/server/contracts";

export function missingOrder() {
  return new AppError("order_not_found", "Order reference not found.", {
    status: 404, field: "ref", hint: "Use the exact order.ref returned by prepare_postcard.",
  });
}

export function inputError(issue?: ZodIssue, message = "Invalid order input.", input?: unknown) {
  const field = issue?.path.join(".");
  const address = issue && addressIssueError(issue, input);
  if (address) return address;
  if (field === "mode") {
    const guidance = testModeAllowed(process.env.VERCEL_ENV)
      ? 'Set mode to "test" (free sandbox, never printed) or "live".'
      : 'Set mode to "live". Nothing is charged until the person pays on the checkout page.';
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

type AddressField = keyof typeof AddressSchema.shape;

/** What each address field holds, quoted in validation messages. */
const ADDRESS_FIELD_FORMATS: Record<AddressField, string> = {
  name: "recipient full name",
  line1: "street and house number",
  line2: "apartment, floor, c/o",
  postalCode: "postal code",
  city: "city or town",
  state: "state, province or region",
  country: "2-letter ISO 3166-1 alpha-2 country code, e.g. US",
};

const STATE_FORMATS: Record<string, string> = {
  US: "2-letter state code, e.g. CA",
  CA: "2-letter province code, e.g. ON",
  AU: "state or territory abbreviation, e.g. NSW",
};

/** Keys agents commonly send instead of ours. Unknown keys are otherwise stripped silently. */
const ADDRESS_KEY_ALIASES: Record<string, AddressField> = {
  region: "state", province: "state", stateCode: "state", state_code: "state", stateOrProvince: "state",
  zip: "postalCode", zipCode: "postalCode", zip_code: "postalCode", postcode: "postalCode", postCode: "postalCode",
  postal_code: "postalCode", postal: "postalCode",
  street: "line1", street1: "line1", address1: "line1", addressLine1: "line1", address_line1: "line1", line_1: "line1",
  street2: "line2", address2: "line2", addressLine2: "line2", address_line2: "line2", line_2: "line2",
  town: "city", locality: "city",
  countryCode: "country", country_code: "country",
  fullName: "name", full_name: "name", recipient: "name",
};

function rawAddress(input: unknown, index: number): Record<string, unknown> | undefined {
  if (!input || typeof input !== "object" || !("recipients" in input) || !Array.isArray(input.recipients)) return;
  const recipient: unknown = input.recipients[index];
  if (!recipient || typeof recipient !== "object" || !("address" in recipient)) return;
  const address = recipient.address;
  return address && typeof address === "object" && !Array.isArray(address) ? address as Record<string, unknown> : undefined;
}

function addressHint(field: AddressField, address: Record<string, unknown> | undefined) {
  const keys = Object.keys(address ?? {});
  const alias = keys.find((key) => ADDRESS_KEY_ALIASES[key] === field);
  const allowed = Object.keys(AddressSchema.shape);
  const unknown = keys.filter((key) => !allowed.includes(key));
  const parts = alias
    ? [`Rename "${alias}" to "${field}".`]
    : [`Ask the user for the ${ADDRESS_FIELD_FORMATS[field].split(",")[0]}; never guess address fields.`];
  if (unknown.length) parts.push(`Unknown address keys are ignored (${unknown.map((key) => `"${key}"`).join(", ")}); allowed keys: ${allowed.join(", ")}.`);
  return parts.join(" ");
}

function addressFieldError(index: number, field: AddressField, problem: string, address: Record<string, unknown> | undefined) {
  const path = `recipients.${index}.address.${field}`;
  return new AppError("validation_failed", `${path} ${problem}.`, { status: 400, field: path, hint: addressHint(field, address) });
}

/** Rewrites a schema issue on recipients.N.address.<field> into a message naming the field and its expected format. */
function addressIssueError(issue: ZodIssue, input: unknown) {
  const [root, index, segment, field] = issue.path;
  if (root !== "recipients" || typeof index !== "number" || segment !== "address") return;
  const address = rawAddress(input, index);
  if (field === undefined) {
    return new AppError("validation_failed", `recipients.${index}.address must be an object with ${Object.keys(AddressSchema.shape).join(", ")}.`, {
      status: 400, field: `recipients.${index}.address`, hint: "Send the address as an object; never guess address fields.",
    });
  }
  if (typeof field !== "string" || !(field in AddressSchema.shape)) return;
  const key = field as AddressField;
  const format = ADDRESS_FIELD_FORMATS[key];
  const value = address?.[key];
  if (key === "country") return addressFieldError(index, key, `must be a ${format}`, address);
  if (value === undefined || value === null) return addressFieldError(index, key, `is required (${format})`, address);
  if (typeof value !== "string") return addressFieldError(index, key, `must be a string (${format})`, address);
  if (issue.code === "too_small") return addressFieldError(index, key, `must not be empty (${format})`, address);
  if (issue.code === "too_big") return addressFieldError(index, key, `must be at most ${issue.maximum} characters (${format})`, address);
}

function shippable(country: string) {
  try { assertShippable(country); return true; } catch { return false; }
}

/**
 * Country-specific required fields (state for US/CA/AU, postal code where the country uses one), checked on the raw
 * input so a misnamed key such as "region" can be pointed out. Unknown countries are left to assertShippable.
 */
export function addressRequirementError(input: unknown) {
  if (!input || typeof input !== "object" || !("recipients" in input) || !Array.isArray(input.recipients)) return;
  for (let index = 0; index < Math.min(input.recipients.length, LIMITS.maxRecipients); index++) {
    const address = rawAddress(input, index);
    if (!address || typeof address.country !== "string" || !shippable(address.country)) continue;
    const country = address.country.trim().toUpperCase();
    const required = addressRequirements(country);
    const missing = (key: AddressField) => typeof address[key] !== "string" || !(address[key] as string).trim();
    if (required.postalCode && missing("postalCode")) {
      return addressFieldError(index, "postalCode", `is required for ${country} addresses (${ADDRESS_FIELD_FORMATS.postalCode})`, address);
    }
    if (required.state && missing("state")) {
      return addressFieldError(index, "state", `is required for ${country} addresses (${STATE_FORMATS[country] ?? ADDRESS_FIELD_FORMATS.state})`, address);
    }
  }
}
