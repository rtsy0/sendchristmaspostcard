import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { PreviewImage } from "@/components/PreviewImage";
import type { OrderStatus } from "@/core/constants";
import { COUNTRY_NAMES } from "@/core/countries";
import { AppError } from "@/server/contracts";
import { getOrderReview } from "@/server/orders/service";
import { cancelFromReview, payFromReview } from "./actions";
import styles from "../../create/order.module.css";

export const metadata: Metadata = { title: "Your postcard order", robots: { index: false, follow: false } };
export const instant = false;

const statusLabels: Record<OrderStatus, string> = {
  awaiting_payment: "Awaiting payment", paid: "Paid", held_for_review: "In review", submitted: "Sent to print", printed: "Printed",
  mailed: "Mailed", cancelled: "Cancelled", refunded: "Refunded", failed: "Needs attention", expired: "Expired",
};
const stages: OrderStatus[] = ["awaiting_payment", "paid", "submitted", "printed", "mailed"];

export default async function OrderPage({ params, searchParams }: PageProps<"/o/[ref]">) {
  await connection();
  const [{ ref }, query] = await Promise.all([params, searchParams]);
  let review;
  try { review = await getOrderReview(ref); }
  catch (error) {
    if (error instanceof AppError && error.code === "order_not_found") notFound();
    throw error;
  }
  const { order, quote, backs } = review;
  const payable = order.status === "awaiting_payment";
  const cancellable = ["awaiting_payment", "paid", "held_for_review", "submitted", "failed"].includes(order.status);
  return (
    <>
      <PageHeader title="Your postcard order" lead={statusLabels[order.status]} />
      <Container width="wide">
        <div className={styles.flow}>
          {order.mode === "test" && <p className={styles.notice}><strong>TEST order</strong> · Use <strong>4242 4242 4242 4242</strong> in Stripe Checkout. No postcard will be printed or mailed.</p>}
          {query.paid === "1" && payable && <p role="status">Waiting for Stripe to confirm the payment. <a href={`/o/${ref}?paid=1`}>Refresh status</a></p>}
          {query.checkout && <p className={styles.error} role="alert">Checkout is currently unavailable. Try again if this order is still awaiting payment.</p>}
          {query.cancel && <p className={styles.error} role="alert">{query.cancel === "confirmation" ? "Confirm cancellation before submitting." : "No remaining card could be cancelled."}</p>}
          <section aria-label="Order progress" className={styles.panel}>
            <h2>Order status</h2>
            {stages.includes(order.status) ? (
              <ol className={styles.inline}>{stages.map((status) => <li key={status} aria-current={status === order.status ? "step" : undefined}>{statusLabels[status]}</li>)}</ol>
            ) : <p>{statusLabels[order.status]}{order.status === "held_for_review" ? " · Usually reviewed within 12 hours." : ""}</p>}
          </section>
          {order.frontPreviewUrl && (
            <section aria-label="Postcard previews" className={styles.panel}>
              <h2>Postcard previews</h2>
              <div className={styles.previewGrid}>
                <figure><PreviewImage priority src={new URL(order.frontPreviewUrl).pathname} alt="Front preview" width={1200} height={850} /><figcaption>Front</figcaption></figure>
                {query.paid !== "1" && backs.map((back, index) => back && <figure key={back}><PreviewImage src={new URL(back).pathname} alt={`Back preview for recipient ${index + 1}`} width={1200} height={850} />
                  <figcaption>Back · Recipient {index + 1}</figcaption></figure>)}
              </div>
            </section>
          )}
          <section className={styles.panel} aria-label="Order charges">
            <h2>Order total · {quote.total.formatted}</h2>
            <table className={styles.summaryTable}>
              <thead><tr><th>Destination</th><th>Status</th><th>Price</th></tr></thead>
              <tbody>{order.recipients.map(({ index, country, status, refundStatus }) => (
                <tr key={index}><td>{COUNTRY_NAMES[country] ?? country}</td><td>{status.replaceAll("_", " ")}{refundStatus === "pending" ? " · Refund pending" : refundStatus === "refunded" ? " · Refunded" : ""}</td><td>{quote.lines[index]?.unitPrice.formatted}</td></tr>
              ))}</tbody>
            </table>
            {quote.notes.map((note) => <p key={note} className={styles.hint}>{note}</p>)}
            {payable && <form action={payFromReview}><input type="hidden" name="ref" value={ref} /><button className={styles.primary} type="submit">Pay with Stripe</button></form>}
          </section>
          {cancellable && <details className={styles.panel}><summary>Cancel order</summary><form action={cancelFromReview} className={styles.actions}>
            <input type="hidden" name="ref" value={ref} /><label htmlFor="confirm-cancel"><input id="confirm-cancel" type="checkbox" name="confirm" value="yes" required /> Confirm cancellation</label>
            <button type="submit">Cancel order</button>
          </form></details>}
        </div>
      </Container>
    </>
  );
}
