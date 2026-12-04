import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { formatMoney } from "@/core/money";
import { db } from "@/server/db/client";
import { orders, recipients } from "@/server/db/schema";
import { providerReference } from "@/server/fulfillment/local-common";
import { printoneReferenceFor } from "@/server/fulfillment/printone";
import { isAdmin } from "@/server/security/admin";
import { applyAdminDecision } from "./actions";
import styles from "../(site)/create/order.module.css";

export const metadata: Metadata = { title: "Postcard administration", robots: { index: false, follow: false } };
export const instant = false;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if (!isAdmin(await headers())) notFound();
  const query = await searchParams;
  const paidStatuses = ["paid", "failed", "submitted", "printed", "mailed", "held_for_review"] as const;
  const liveShutdown = process.env.LIVE_MODE_ENABLED !== "true";
  const shutdownIssue = liveShutdown ? and(eq(orders.mode, "live"), eq(orders.status, "paid")) : undefined;
  const unallocated = sql<number>`greatest(0,
    coalesce((${orders.stripeChargeRefunds} -> ${orders.stripePaymentIntentId} ->> 'amount')::integer, 0)
    - coalesce((select sum(${recipients.unitAmount}) from ${recipients} where ${recipients.orderId} = ${orders.id}
      and (${recipients.refundedAt} is not null or (${recipients.refundRequestedAt} is null
        and ${recipients.status} in ('cancelled', 'rejected')))), 0))`.mapWith(Number);
  const issue = or(
    eq(recipients.status, "failed"),
    and(eq(recipients.status, "pending"), or(isNotNull(recipients.providerOrderId), isNotNull(recipients.submitStartedAt),
      sql`${recipients.createdAt} <= now() - interval '10 minutes'`, sql`${unallocated} > 0`, shutdownIssue)),
    isNotNull(recipients.cancelRequestedAt),
    and(isNotNull(recipients.refundRequestedAt), isNull(recipients.refundedAt)),
  );
  const filter = query.status === "held_for_review" ? eq(orders.status, "held_for_review")
    : query.status === "fulfilment"
      ? and(isNotNull(orders.paidAt), inArray(orders.status, paidStatuses), or(
        sql`${unallocated} > 0`,
        sql`exists (select 1 from ${recipients} where ${recipients.orderId} = ${orders.id} and ${issue})`,
      ))
      : undefined;
  const entries = await db.select({
    id: orders.id, ref: orders.ref, status: orders.status, mode: orders.mode, total: orders.totalAmount, currency: orders.currency,
    paymentIntent: orders.stripePaymentIntentId, photoKey: orders.photoKey, createdAt: orders.createdAt, unallocated,
  }).from(orders).where(filter).orderBy(desc(orders.createdAt)).limit(50);
  const paidIds = entries.filter(({ status }) => paidStatuses.some((paidStatus) => status === paidStatus)).map(({ id }) => id);
  const affected = paidIds.length ? await db.select({
    orderId: recipients.orderId, index: recipients.index, status: recipients.status, provider: recipients.provider, providerId: recipients.providerOrderId,
    dispatchedAt: recipients.submitDispatchedAt, startedAt: recipients.submitStartedAt, attempts: recipients.submitAttempts,
    cancelRequestedAt: recipients.cancelRequestedAt, refundRequestedAt: recipients.refundRequestedAt, refundedAt: recipients.refundedAt,
  }).from(recipients).innerJoin(orders, eq(recipients.orderId, orders.id))
    .where(and(inArray(recipients.orderId, paidIds), issue)).orderBy(recipients.index) : [];
  return (
    <main>
      <PageHeader title="Postcard administration" lead="Recent orders and moderation review." />
      <Container width="wide">
        <div className={styles.flow}>
          <nav aria-label="Order filters" className={styles.inline}><Link href="/admin">All orders</Link><Link href="/admin?status=held_for_review">Awaiting review</Link><Link href="/admin?status=fulfilment">Fulfilment issues</Link></nav>
          {query.error && <p className={styles.error} role="alert">That order action could not be completed.</p>}
          {!entries.length && <p>No orders match this filter.</p>}
          {entries.map(({ id, ref, mode, status, total, currency, paymentIntent, photoKey, createdAt, unallocated }) => (
            <section key={ref} className={styles.panel}>
              <h2>{status.replaceAll("_", " ")} · {formatMoney(total, currency)}</h2>
              <p>{mode === "test" ? "Test" : "Live"} · <time dateTime={createdAt.toISOString()}>{createdAt.toISOString().slice(0, 10)}</time></p>
              <nav className={styles.inline} aria-label="Order details"><a href={`/o/${ref}`}>Open order</a>
                {paymentIntent && /^pi_[a-z0-9_]+$/i.test(paymentIntent) && <a rel="noreferrer" href={`https://dashboard.stripe.com/${mode === "test" ? "test/" : ""}payments/${paymentIntent}`}>Stripe payment</a>}
              </nav>
              {liveShutdown && mode === "live" && status === "paid" && <p>Live dispatch is disabled.</p>}
              {unallocated > 0 && status !== "refunded" && <p>Unallocated Stripe refunds {formatMoney(unallocated, currency)}. Dispatch is blocked.</p>}
              {status === "held_for_review" && photoKey && <Image unoptimized alt="Photo submitted for review" src={`/admin/photos/${ref}`} width={640} height={480} style={{ maxWidth: "100%", height: "auto" }} />}
              {affected.filter((item) => item.orderId === id).map((item) => {
                const refundPending = item.refundRequestedAt && !item.refundedAt;
                const ambiguous = item.dispatchedAt || (item.startedAt && item.attempts === 0);
                const reference = item.providerId ?? (item.provider === "printone" ? printoneReferenceFor(ref, item.index)
                  : item.provider === "lob" ? providerReference(ref, "lob")
                    : item.provider === "stannp" ? providerReference(ref, "stannp", item.index) : null);
                return (
                  <form key={item.index} action={applyAdminDecision} className={styles.actions}>
                    <input type="hidden" name="ref" value={ref} />
                    <input type="hidden" name="index" value={item.index} />
                    <p>Card {item.index + 1} · {refundPending ? "Refund pending" : item.cancelRequestedAt ? "Cancellation pending" : item.status}</p>
                    {reference && <p>{item.provider} · <code>{reference}</code></p>}
                    <button type="submit" name="decision" value="retry">Retry</button>
                    <button type="submit" name="decision" value="refund">Refund</button>
                    {!item.providerId && ambiguous && <label><input type="checkbox" name="confirmed-unsent" value="yes" /> I verified that the provider never dispatched this card</label>}
                  </form>
                );
              })}
              {(status === "held_for_review" || (status === "paid" && !affected.some((item) => item.orderId === id))) && <form action={applyAdminDecision} className={styles.actions}>
                <input type="hidden" name="ref" value={ref} />
                {status === "held_for_review" ? <><button type="submit" name="decision" value="approve">Approve and submit</button><button type="submit" name="decision" value="reject">Reject and refund</button></>
                  : <button type="submit" name="decision" value="retry">Retry submission</button>}
              </form>}
            </section>
          ))}
        </div>
      </Container>
    </main>
  );
}
