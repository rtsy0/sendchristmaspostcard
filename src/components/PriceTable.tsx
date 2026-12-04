import { DESTINATION_PRICES } from "@/lib/display";
import styles from "./Tables.module.css";

/** Per-card price for each destination, in the currency an order to it alone is charged in (from PRICES). */
export function PriceTable({ caption }: { caption?: string }) {
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={caption ? styles.caption : "visually-hidden"}>
          {caption ?? "Price per postcard, including printing, postage and VAT"}
        </caption>
        <thead>
          <tr>
            <th scope="col">Destination</th>
            <th scope="col" className={styles.num}>Price per card</th>
          </tr>
        </thead>
        <tbody>
          {DESTINATION_PRICES.map(({ key, label, note, price }) => (
            <tr key={key}>
              <th scope="row">
                {label}
                <span className={styles.sub}>{note}</span>
              </th>
              <td className={styles.num}>{price}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
