import Link from "next/link";
import type { ReactNode } from "react";
import { parseMarkdownTable } from "./markdown-table";
import styles from "./Prose.module.css";
import tableStyles from "./Tables.module.css";

/**
 * Renders the small Markdown subset used in src/content: #/##/### headings, paragraphs
 * (single newlines become line breaks), "- " lists, fenced code blocks (no blank lines inside),
 * pipe tables, **bold**, `code` and [links](href).
 * Content is our own, never user input.
 */
export function Prose({ markdown, className }: { markdown: string; className?: string }) {
  return <div className={`${styles.prose} ${className ?? ""}`}>{renderBlocks(markdown)}</div>;
}

export function renderBlocks(markdown: string): ReactNode[] {
  const blocks = markdown.trim().split(/\n{2,}/);
  return blocks.map((block, i) => {
    const lines = block.split("\n");
    if (lines[0].startsWith("```") && lines[lines.length - 1].startsWith("```")) {
      return (
        <pre key={i}>
          <code>{lines.slice(1, -1).join("\n")}</code>
        </pre>
      );
    }
    const table = parseMarkdownTable(block);
    if (table) {
      return (
        <div key={i} className={tableStyles.wrap}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                {table.header.map((cell, j) => (
                  <th key={j} scope="col" className={table.align[j] === "right" ? tableStyles.num : undefined}>{inline(cell, `${i}-h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, j) => j === 0
                    ? <th key={j} scope="row">{inline(cell, `${i}-${r}-${j}`)}</th>
                    : <td key={j} className={table.align[j] === "right" ? tableStyles.num : undefined}>{inline(cell, `${i}-${r}-${j}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(lines[0]);
    if (heading && lines.length === 1) {
      const level = heading[1].length;
      const text = inline(heading[2], `h${i}`);
      const id = slugify(heading[2]);
      if (level <= 2) return <h2 key={i} id={id}>{text}</h2>;
      return <h3 key={i} id={id}>{text}</h3>;
    }
    if (lines.every((l) => l.startsWith("- "))) {
      return (
        <ul key={i}>
          {lines.map((l, j) => (
            <li key={j}>{inline(l.slice(2), `${i}-${j}`)}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i}>
        {lines.map((l, j) => (
          <span key={j}>
            {j > 0 && <br />}
            {inline(l, `${i}-${j}`)}
          </span>
        ))}
      </p>
    );
  });
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(INLINE).map((part, k) => {
    const key = `${keyPrefix}-${k}`;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={key}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const [, label, href] = link;
      return href.startsWith("/") && !/\.\w+$/.test(href) ? (
        <Link key={key} href={href}>
          {label}
        </Link>
      ) : (
        <a key={key} href={href}>
          {label}
        </a>
      );
    }
    return part;
  });
}
