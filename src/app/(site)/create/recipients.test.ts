import { describe, expect, it } from "vitest";
import { LIMITS } from "@/core/constants";
import { addRecipient, blankRecipient, canAddRecipient, recipientFieldName, recipientCountMessage, removeRecipient, updateRecipient } from "./recipients";

describe("recipient list state", () => {
  it("starts with one blank recipient with unique ids", () => {
    const list = [blankRecipient()];
    expect(list).toHaveLength(1);
    expect(blankRecipient().key).not.toBe(blankRecipient().key);
  });

  it("adds blocks up to the limit and then refuses", () => {
    let list = [blankRecipient()];
    while (canAddRecipient(list)) list = addRecipient(list);
    expect(list).toHaveLength(LIMITS.maxRecipients);
    expect(addRecipient(list)).toBe(list);
  });

  it("removes a block but never the first one", () => {
    const list = addRecipient(addRecipient([blankRecipient()]));
    const next = removeRecipient(list, 1);
    expect(next.map((r) => r.key)).toEqual([list[0].key, list[2].key]);
    expect(removeRecipient(list, 0)).toBe(list);
  });

  it("keeps typed values when another block is removed", () => {
    let list = addRecipient(addRecipient([blankRecipient()]));
    list = updateRecipient(list, 2, "name", "Third");
    list = removeRecipient(list, 1);
    expect(list[1].values.name).toBe("Third");
  });

  it("names fields by their position so the server action reads them in order", () => {
    expect(recipientFieldName(0, "name")).toBe("recipient.0.name");
    expect(recipientFieldName(3, "message")).toBe("recipient.3.message");
  });

  it("describes the count politely", () => {
    expect(recipientCountMessage(1)).toBe(`1 recipient. You can add up to ${LIMITS.maxRecipients - 1} more.`);
    expect(recipientCountMessage(2)).toBe(`2 recipients. You can add up to ${LIMITS.maxRecipients - 2} more.`);
    expect(recipientCountMessage(LIMITS.maxRecipients)).toBe(`${LIMITS.maxRecipients} recipients. That is the maximum.`);
  });
});
