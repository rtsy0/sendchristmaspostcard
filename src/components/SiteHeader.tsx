import Link from "next/link";
import { BRAND } from "@/core/constants";
import { createHref, FEATURED_DESIGN_ID } from "@/content/designs";
import { Button } from "./Button";
import { Container } from "./Container";
import { LogoMark } from "./Logo";
import styles from "./SiteHeader.module.css";

export const NAV_LINKS = [
  { href: "/#designs", label: "Designs" },
  { href: "/pricing", label: "Prices & dates" },
  { href: "/faq", label: "FAQ" },
  { href: "/agents", label: "For AI agents" },
] as const;

/** Site header on pine, with the airmail edge along the very top. */
export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Container width="wide" className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label={`${BRAND}, home`}>
          <LogoMark holeColor="#123b2f" />
          <span className={styles.wordmark}>{BRAND}</span>
        </Link>
        <nav aria-label="Main" className={styles.nav}>
          <ul>
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <Button href={createHref(FEATURED_DESIGN_ID, "en")} className={styles.cta}>
          Send a card
        </Button>
      </Container>
    </header>
  );
}
