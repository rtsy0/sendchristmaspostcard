import { describe, expect, it } from "vitest";
import { parseMarkdownTable } from "./markdown-table";

describe("parseMarkdownTable", () => {
  it("parses a pipe table with alignment", () => {
    const table = parseMarkdownTable("| Service | Price |\n| --- | ---: |\n| Us | €3.25 |\n| Them | £2.99 |");
    expect(table).toEqual({
      header: ["Service", "Price"],
      align: ["left", "right"],
      rows: [["Us", "€3.25"], ["Them", "£2.99"]],
    });
  });

  it("keeps pipes inside inline code and escaped pipes out of the split", () => {
    const table = parseMarkdownTable("| a | b |\n| --- | --- |\n| `x \\| y` | z |");
    expect(table?.rows).toEqual([["`x | y`", "z"]]);
  });

  it("returns undefined for anything that is not a table", () => {
    expect(parseMarkdownTable("| just a line |")).toBeUndefined();
    expect(parseMarkdownTable("Paragraph\n| a | b |")).toBeUndefined();
    expect(parseMarkdownTable("| a | b |\n| not | separator |")).toBeUndefined();
  });
});
