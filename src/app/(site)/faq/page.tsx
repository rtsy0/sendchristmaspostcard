import { headers } from "next/headers";
import { Container } from "@/components/Container";
import { FaqList } from "@/components/FaqList";
import { JsonLd } from "@/components/JsonLd";
import { PageHeader } from "@/components/PageHeader";
import { faq } from "@/content/faq";
import { FROM_PRICE } from "@/lib/display";
import { CONTACT_EMAIL, pageMetadata } from "@/lib/site";
import { FAQ_ENTRIES } from "@/server/seo/content";
import { faqJsonLd } from "@/server/seo/jsonld";
import styles from "../content.module.css";

export const metadata = pageMetadata({
  title: "Postcard FAQ: prices, deadlines and refunds",
  description: `Find Christmas postcard order deadlines, prices from ${FROM_PRICE} with postage, and answers about delivery, refunds, returns and how long we keep your data.`,
  path: "/faq",
});

export default async function FaqPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <JsonLd data={faqJsonLd(FAQ_ENTRIES)} nonce={nonce} />
      <PageHeader title="Questions and answers" lead="Prices, Christmas dates, refunds and what happens to your data." />
      <Container width="narrow" className={styles.body}>
        <FaqList items={faq} openFirst />
        <p className={styles.note}>
          Something else? Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </Container>
    </>
  );
}
