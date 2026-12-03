import { Stamp } from "./Stamp";
import styles from "./PostcardBack.module.css";

/** The writing side of a postcard: message left, stamp and address right. Sample content only. */
export function PostcardBack({
  message = "Dear Oma, the tree is up and the children have hung every bauble on the same branch. We miss you and can't wait for spring. Frohe Weihnachten!",
  from = "Ania, Tomek & the twins",
  address = ["Mrs Helga Brandt", "Lindenstraße 14", "80331 München", "Germany"],
}: {
  message?: string;
  from?: string;
  address?: string[];
}) {
  return (
    <div className={styles.back}>
      <div className={styles.message}>
        <p>{message}</p>
        <p className={styles.from}>{from}</p>
      </div>
      <div className={styles.rule} />
      <div className={styles.right}>
        <Stamp className={styles.stamp} width={44} height={52} holeColor="#fbf9f4" paper="#efe6d2">
          <rect width="100%" height="100%" fill="#a3162f" />
          <path d="M18 7 L28 30 L8 30 Z" fill="#f3efe4" transform="translate(0 4)" />
        </Stamp>
        <ul className={styles.address} aria-label="Address">
          {address.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
