import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { formatMoney } from "@/core/money";
import { db } from "@/server/db/client";
import { orders } from "@/server/db/schema";
import { isAdmin } from "@/server/security/admin";
import { applyAdminDecision } from "./actions";
import styles from "../(site)/create/order.module.css";

export const metadata: Metadata = { title: "Postcard administration", robots: { index: false, follow: false } };
export const instant = false;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if (!isAdmin(await headers())) notFound();
  const query = await searchParams;
  const filter = query.status === "held_for_review";
  const entries = await db.select({
    ref: orders.ref, status: orders.status, mode: orders.mode, total: orders.totalAmount, currency: orders.currency,
    paymentIntent: orders.stripePaymentIntentId, photoKey: orders.photoKey, createdAt: orders.createdAt,
  }).from(orders).where(filter ? eq(orders.status, "held_for_review") : undefined).orderBy(desc(orders.createdAt)).limit(50);
  return (
    <main>
      <PageHeader title="Postcard administration" lead="Recent orders and moderation review." />
      <Container width="wide">
        <div className={styles.flow}>
          <nav aria-label="Order filters" className={styles.inline}><Link href="/admin">All orders</Link><Link href="/admin?status=held_for_review">Awaiting review</Link></nav>
          {query.error && <p className={styles.error} role="alert">That order action could not be completed.</p>}
          {!entries.length && <p>No orders match this filter.</p>}
          {entries.map(({ ref, mode, status, total, currency, paymentIntent, photoKey, createdAt }) => (
            <section key={ref} className={styles.panel}>
              <h2>{status.replaceAll("_", " ")} · {formatMoney(total, currency)}</h2>
              <p>{mode === "test" ? "Test" : "Live"} · <time dateTime={createdAt.toISOString()}>{createdAt.toISOString().slice(0, 10)}</time></p>
              <nav className={styles.inline} aria-label="Order details"><a href={`/o/${ref}`}>Open order</a>
                {paymentIntent && /^pi_[a-z0-9_]+$/i.test(paymentIntent) && <a rel="noreferrer" href={`https://dashboard.stripe.com/${mode === "test" ? "test/" : ""}payments/${paymentIntent}`}>Stripe payment</a>}
              </nav>
              {status === "held_for_review" && photoKey && <Image unoptimized alt="Photo submitted for review" src={`/admin/photos/${ref}`} width={640} height={480} style={{ maxWidth: "100%", height: "auto" }} />}
              {(status === "held_for_review" || status === "paid") && <form action={applyAdminDecision} className={styles.actions}>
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
