import { COMPARE_CHECKED_LONG, homeComparison } from "@/content/guides/compare";
import styles from "./Tables.module.css";

/** One postcard with postage: our price next to three well-known services' list prices (sourced on /compare). */
export function PriceCompareTable() {
  const rows = homeComparison();
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={styles.caption}>
          One postcard, postage included
          <span className={styles.sub}>
            With the lowest delivery option, from each service&apos;s own site on {COMPARE_CHECKED_LONG}. Other currencies
            aren&apos;t converted.
          </span>
        </caption>
        <thead>
          <tr>
            <th scope="col">Service</th>
            <th scope="col" className={styles.num}>To Europe</th>
            <th scope="col" className={styles.num}>To the UK</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.service} className={row.ours ? styles.ours : undefined}>
              <th scope="row">
                {row.service}
                {row.note && <span className={styles.sub}>{row.note}</span>}
              </th>
              <td className={styles.num}>{row.europe ?? "–"}</td>
              <td className={styles.num}>{row.uk ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
