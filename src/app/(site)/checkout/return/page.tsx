import type { Metadata } from "next";
import { cookies } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { checkoutReturnCookie } from "@/server/orders/checkout-return";
import { getCheckoutReturn } from "@/server/orders/service";
import styles from "../../create/order.module.css";

export const metadata: Metadata = { title: "Checkout status", robots: { index: false, follow: false } };
export const instant = false;

// Polish time, like every order-by date on the site.
const printDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Europe/Warsaw" });

export default async function CheckoutReturnPage({ searchParams }: PageProps<"/checkout/return">) {
  const [{ session_id: sessionId, cancelled }, jar] = await Promise.all([searchParams, cookies()]);
  if (typeof sessionId !== "string") notFound();
  const result = await getCheckoutReturn(sessionId);
  if (!result) notFound();

  const { paid, nextPrint, front, ref } = result;
  const manage = jar.get(checkoutReturnCookie(ref))?.value === "1";
  const status = paid ? "Payment confirmed" : cancelled === "1" ? "Checkout cancelled · Payment unconfirmed" : "Payment unconfirmed";
  return (
    <>
      <PageHeader title="Checkout status" lead={status} />
      <Container width="narrow">
        <div className={styles.flow}>
          {front && <figure className={styles.panel}>
            <Image unoptimized src={new URL(front).pathname} alt="Front preview" width={1200} height={850} style={{ maxWidth: "100%", height: "auto" }} />
          </figure>}
          <p>Next print date <time dateTime={nextPrint.toISOString()}>{printDate.format(nextPrint)}</time></p>
          {manage && <p><a href={`/o/${ref}`}>Manage your order</a></p>}
        </div>
      </Container>
    </>
  );
}
