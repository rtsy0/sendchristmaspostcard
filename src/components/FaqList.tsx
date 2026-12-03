import type { FaqItem } from "@/content/faq";
import { Prose } from "./Prose";
import styles from "./FaqList.module.css";

/** Questions as native disclosure widgets: work without JS and are easy for agents to read. */
export function FaqList({ items, openFirst = false }: { items: FaqItem[]; openFirst?: boolean }) {
  return (
    <div className={styles.list}>
      {items.map((item, i) => (
        <details key={item.q} className={styles.item} open={openFirst && i === 0}>
          <summary className={styles.q}>
            <span>{item.q}</span>
            <span className={styles.icon} aria-hidden="true" />
          </summary>
          <Prose markdown={item.a} className={styles.a} />
        </details>
      ))}
    </div>
  );
}
