import Link from "next/link";
import { HEADLINE_CUTOFF, orderByInstant, shortDate } from "@/lib/display";
import { DaysLeft } from "./DaysLeft";
import styles from "./CountdownChip.module.css";

/**
 * "Order by Dec 16 for Germany & UK". The sentence is static, server-rendered text from the
 * per-supplier cutoff rules; the days-left count is added in the browser.
 */
export function CountdownChip({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { label, orderBy } = HEADLINE_CUTOFF;
  return (
    <p className={`${styles.chip} ${styles[tone]}`}>
      <span className={styles.dot} aria-hidden="true" />
      <span>
        <time dateTime={orderBy}>Order by {shortDate(orderBy)}</time> for {label}
      </span>
      <DaysLeft deadline={orderByInstant(orderBy)} className={styles.left} />
      <Link href="/pricing#order-by" className={styles.more}>
        Other countries
      </Link>
    </p>
  );
}
