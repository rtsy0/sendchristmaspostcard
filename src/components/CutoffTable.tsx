import { cutoffRows, longDate, orderByInstant, type CutoffRow } from "@/lib/display";
import styles from "./Tables.module.css";

/** Christmas order-by dates and delivery estimates per destination, each under the supplier that prints it. */
export function CutoffTable({ caption, rows = cutoffRows() }: { caption?: string; rows?: CutoffRow[] }) {
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={caption ? styles.caption : "visually-hidden"}>
          {caption ?? "Order-by dates for delivery before Christmas"}
        </caption>
        <thead>
          <tr>
            <th scope="col">Sending to</th>
            <th scope="col">Order by</th>
            <th scope="col" className={styles.num}>
              Delivery
              <span className={styles.sub}>after printing</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                {r.label}
                {r.key.endsWith("-rest") && <span className={styles.sub}>{r.countries[0]}</span>}
                {r.provider !== "printone" && <span className={styles.sub}>Printed in {r.printedIn}</span>}
              </th>
              <td>
                <time dateTime={orderByInstant(r.orderBy)} className={styles.date}>
                  {longDate(r.orderBy)}
                </time>
              </td>
              <td className={styles.num}>
                {r.deliveryDays[0]} to {r.deliveryDays[1]} working days
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
