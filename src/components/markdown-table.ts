/** A GitHub-style pipe table, parsed from one Markdown block. Content is our own, never user input. */
export type MarkdownTable = { header: string[]; align: ("left" | "right")[]; rows: string[][] };

function cells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

const SEPARATOR = /^:?-{3,}:?$/;

export function parseMarkdownTable(block: string): MarkdownTable | undefined {
  const lines = block.trim().split("\n");
  if (lines.length < 2 || !lines.every((line) => line.trim().startsWith("|"))) return undefined;
  const header = cells(lines[0]);
  const separator = cells(lines[1]);
  if (separator.length !== header.length || !separator.every((cell) => SEPARATOR.test(cell))) return undefined;
  return {
    header,
    align: separator.map((cell) => (cell.endsWith(":") ? "right" : "left")),
    rows: lines.slice(2).map(cells),
  };
}
