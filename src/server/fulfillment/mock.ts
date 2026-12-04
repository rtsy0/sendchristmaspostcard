/**
 * Mock fulfilment provider for test mode until print.one test keys exist. Nothing is printed.
 *
 * Behaves like print.one where it matters to callers:
 * - deterministic ids `mock_{ref}_{recipientIndex}`, idempotent on (ref, recipientIndex)
 * - validates addresses with print.one's documented rules and rejects bad ones on submit
 * - status progresses submitted → printed → mailed on a (injectable) clock
 * - cancel works only while still `submitted`
 * State is in memory per process; ids it has never seen report `submitted`.
 */
import type { RecipientStatus } from "@/core/constants";
import type { Address } from "@/core/schemas";
import { AppError, type FulfilmentOrder, type ProviderItemStatus } from "@/server/contracts";

import type { TrackedFulfilmentProvider } from "./submission";

export interface MockOptions {
  now?: () => Date;
  /** Time from submit until the mock reports `printed`. Default 10 minutes. */
  printAfterMs?: number;
  /** Time from submit until the mock reports `mailed`. Default 30 minutes. */
  mailAfterMs?: number;
}

export interface MockProvider extends TrackedFulfilmentProvider {
  readonly name: "mock";
  validateAddress(address: Address): Promise<{ valid: boolean; reason?: string }>;
  /** Number of distinct items held (for tests / admin). */
  submittedCount(): number;
}

interface MockItem {
  submittedAt: number;
  cancelled: boolean;
}

const POSTAL_RULES: Record<string, { re: RegExp; example: string }> = {
  NL: { re: /^\d{4}\s?[A-Za-z]{2}$/, example: "1234 AB" },
  DE: { re: /^\d{5}$/, example: "10115" },
  BE: { re: /^[1-9]\d{3}$/, example: "1000" },
};

/** print.one's documented checks (help.print.one/api/address-validation). */
export function checkAddressLikePrintOne(a: Address): { valid: boolean; reason?: string } {
  if (!/\d/.test(a.line1)) return { valid: false, reason: "Street line must contain a house number." };
  const postal = (a.postalCode ?? "").trim();
  if (!postal) return { valid: false, reason: "Postal code is required." };
  const rule = POSTAL_RULES[a.country.toUpperCase()];
  if (rule && !rule.re.test(postal)) return { valid: false, reason: `Postal code format for ${a.country} is like ${rule.example}.` };
  return { valid: true };
}

export function mockOrderId(ref: string, index: number): string {
  return `mock_${ref}_${index}`;
}

export function createMockProvider(opts: MockOptions = {}): MockProvider {
  const now = () => (opts.now ? opts.now() : new Date()).getTime();
  const printAfter = opts.printAfterMs ?? 10 * 60_000;
  const mailAfter = opts.mailAfterMs ?? 30 * 60_000;
  const items = new Map<string, MockItem>();

  function current(id: string): { status: RecipientStatus; raw: string } {
    const it = items.get(id);
    if (!it) return { status: "submitted", raw: "order_created" };
    if (it.cancelled) return { status: "cancelled", raw: "order_cancelled" };
    const age = now() - it.submittedAt;
    if (age >= mailAfter) return { status: "mailed", raw: "mock_mailed" };
    if (age >= printAfter) return { status: "printed", raw: "order_pdf_delivered" };
    return { status: "submitted", raw: "order_created" };
  }

  return {
    name: "mock",
    tracksDispatch: true,

    async lookupSubmission({ mode, ref, index }) {
      if (mode !== "test") return undefined;
      const providerOrderId = mockOrderId(ref, index);
      return items.has(providerOrderId) ? { recipientIndex: index, providerOrderId, ...current(providerOrderId) } : null;
    },

    async submit(order: FulfilmentOrder, beforeDispatch): Promise<ProviderItemStatus[]> {
      if (order.mode !== "test") {
        throw new AppError("fulfilment_error", "The mock fulfilment provider only accepts test orders.", { retryable: false });
      }
      for (const item of order.items) {
        const id = mockOrderId(order.ref, item.recipientIndex);
        if (items.has(id)) continue;
        const check = checkAddressLikePrintOne(item.address);
        if (!check.valid) {
          throw new AppError("address_invalid", `Address of recipient ${item.recipientIndex} was rejected: ${check.reason}`, {
            status: 422,
            field: `recipients.${item.recipientIndex}.address`,
            retryable: false,
          });
        }
      }
      const submitted: ProviderItemStatus[] = [];
      for (const { recipientIndex } of order.items) {
        const id = mockOrderId(order.ref, recipientIndex);
        if (!items.has(id)) {
          await beforeDispatch?.(recipientIndex);
          items.set(id, { submittedAt: now(), cancelled: false });
        }
        submitted.push({ recipientIndex, providerOrderId: id, ...current(id) });
      }
      return submitted.sort((a, b) => a.recipientIndex - b.recipientIndex);
    },

    async cancel(providerOrderId: string) {
      const it = items.get(providerOrderId);
      if (!it) return { cancelled: false };
      if (it.cancelled) return { cancelled: true };
      if (current(providerOrderId).status !== "submitted") return { cancelled: false };
      it.cancelled = true;
      return { cancelled: true };
    },

    async status(providerOrderId: string) {
      return current(providerOrderId);
    },

    async validateAddress(address: Address) {
      return checkAddressLikePrintOne(address);
    },

    submittedCount() {
      return items.size;
    },
  };
}
