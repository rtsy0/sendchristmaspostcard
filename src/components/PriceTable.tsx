import { CURRENCIES, PRICES, type Currency } from "@/core/constants";
import { formatPrice } from "@/lib/display";
import styles from "./Tables.module.css";

const CURRENCY_NAMES = new Intl.DisplayNames(["en"], { type: "currency" });

/** Per-card prices for every buyer currency and zone, read from PRICES. */
export function PriceTable({ currencies = CURRENCIES, caption }: { currencies?: readonly Currency[]; caption?: string }) {
  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <caption className={caption ? styles.caption : "visually-hidden"}>
          {caption ?? "Price per postcard, including printing, postage and VAT"}
        </caption>
        <thead>
          <tr>
            <th scope="col">You pay in</th>
            <th scope="col" className={styles.num}>
              To Europe
              <span className={styles.sub}>EU, EEA, Switzerland, UK</span>
            </th>
            <th scope="col" className={styles.num}>
              Rest of the world
              <span className={styles.sub}>US, Canada, Australia…</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {currencies.map((c) => (
            <tr key={c}>
              <th scope="row">
                <span className={styles.code}>{c}</span>
                <span className={styles.sub}>{CURRENCY_NAMES.of(c)}</span>
              </th>
              <td className={styles.num}>{formatPrice(PRICES[c].europe, c)}</td>
              <td className={styles.num}>{formatPrice(PRICES[c].world, c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
