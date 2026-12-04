import Link from "next/link";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { BRAND } from "@/core/constants";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/site";
import styles from "../content.module.css";

export const metadata = pageMetadata({
  title: "Contact",
  description: `Get in touch with ${BRAND} about an order, a refund, a data request or a content report.`,
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageHeader title="Contact us" lead="We read every email and usually reply within a day." />
      <Container width="narrow" className={styles.body}>
        <div className={styles.contactCard}>
          <p className={styles.contactLabel}>Email</p>
          <a className={styles.contactEmail} href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
        </div>
        <ul className={styles.points}>
          <li>
            <strong>About an order:</strong> include your order reference (it starts with <code>scp_</code>). Never send
            it in public, because anyone with it can see the order status.
          </li>
          <li>
            <strong>Refunds and cancellations:</strong> see the <Link href="/faq">FAQ</Link> for what we refund and when.
          </li>
          <li>
            <strong>Report a card:</strong> if you received a postcard that is abusive, tell us what it says and where it
            was sent, and we will look into it.
          </li>
          <li>
            <strong>Your data:</strong> ask us to see or delete it. See the <Link href="/legal/privacy">privacy policy</Link>.
          </li>
        </ul>
      </Container>
    </>
  );
}
