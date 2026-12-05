import Link from "next/link";
import { BRAND, CHRISTMAS_YEAR } from "@/core/constants";
import { CONTACT_EMAIL } from "@/lib/site";
import { Container } from "./Container";
import { LogoMark } from "./Logo";
import styles from "./SiteFooter.module.css";

const COLUMNS = [
  {
    title: "Send",
    links: [
      { href: "/christmas-postcard-designs", label: "Card designs" },
      { href: "/pricing", label: "Prices & order-by dates" },
      { href: "/faq", label: "FAQ" },
    ],
  },
  {
    title: "Guides",
    links: [
      { href: "/how-to", label: "Send with Claude or ChatGPT" },
      { href: "/send-christmas-postcard-to", label: "Send a card abroad" },
      { href: "/christmas-mailing-deadlines", label: "Christmas mailing deadlines" },
      { href: "/compare", label: "Compare postcard prices" },
      { href: "/postcard-stamp-prices", label: "Postcard stamp prices" },
      { href: "/built-by-ai-agents", label: "Built by AI agents" },
    ],
  },
  {
    title: "For AI agents",
    links: [
      { href: "/agents", label: "MCP, API & WebMCP" },
      { href: "/docs/api", label: "API documentation" },
      { href: "/docs/mcp", label: "MCP server docs" },
      { href: "/llms.txt", label: "llms.txt" },
      { href: "/openapi.json", label: "OpenAPI" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/legal/terms", label: "Terms" },
      { href: "/legal/privacy", label: "Privacy" },
      { href: "/legal/imprint", label: "Imprint" },
      { href: "/contact", label: "Contact" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Container width="wide">
        <div className={styles.grid}>
          <div className={styles.brand}>
            <LogoMark holeColor="#0b271f" size={36} />
            <p className={styles.name}>{BRAND}</p>
            <p className={styles.tag}>Real postcards, printed in the Netherlands, the UK or the US and posted worldwide.</p>
            <p className={styles.tag}>
              <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title} className={styles.col}>
              <h2 className={styles.colTitle}>{col.title}</h2>
              <ul>
                {col.links.map((l) => (
                  <li key={l.href}>
                    {/\.(txt|json)$/.test(l.href) ? (
                      <a href={l.href}>{l.label}</a>
                    ) : (
                      <Link href={l.href}>{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className={styles.fine}>
          © {CHRISTMAS_YEAR} {BRAND}. Prices include VAT and postage.
        </p>
      </Container>
    </footer>
  );
}
