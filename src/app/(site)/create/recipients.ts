import { LIMITS } from "@/core/constants";

/** Field keys of one recipient block. The server action reads `recipient.<position>.<key>`. */
export const RECIPIENT_FIELDS = ["name", "line1", "line2", "city", "state", "postalCode", "country", "message"] as const;
export type RecipientField = (typeof RECIPIENT_FIELDS)[number];
export type RecipientDraft = { key: string; values: Record<RecipientField, string> };

let counter = 0;
export function blankRecipient(): RecipientDraft {
  counter += 1;
  return { key: `r${counter}`, values: Object.fromEntries(RECIPIENT_FIELDS.map((field) => [field, ""])) as Record<RecipientField, string> };
}

export const canAddRecipient = (list: RecipientDraft[]) => list.length < LIMITS.maxRecipients;
export const addRecipient = (list: RecipientDraft[]) => (canAddRecipient(list) ? [...list, blankRecipient()] : list);
/** The first recipient is required, so it cannot be removed. */
export const removeRecipient = (list: RecipientDraft[], index: number) => (index <= 0 || index >= list.length ? list : list.filter((_, at) => at !== index));
export const updateRecipient = (list: RecipientDraft[], index: number, field: RecipientField, value: string) =>
  list.map((recipient, at) => (at === index ? { ...recipient, values: { ...recipient.values, [field]: value } } : recipient));
export const recipientFieldName = (index: number, field: RecipientField) => `recipient.${index}.${field}`;

export function recipientCountMessage(count: number): string {
  const noun = count === 1 ? "recipient" : "recipients";
  const left = LIMITS.maxRecipients - count;
  return left > 0 ? `${count} ${noun}. You can add up to ${left} more.` : `${count} ${noun}. That is the maximum.`;
}
