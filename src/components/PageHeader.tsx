import type { ReactNode } from "react";
import { Container } from "./Container";
import styles from "./PageHeader.module.css";

/** Title band for content pages: the page's only h1 plus an optional lead paragraph. */
export function PageHeader({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.header}>
      <Container>
        <h1 className={styles.title}>{title}</h1>
        {lead && <p className={styles.lead}>{lead}</p>}
        {children}
      </Container>
    </div>
  );
}
