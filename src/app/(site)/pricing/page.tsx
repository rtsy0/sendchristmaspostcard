import Link from "next/link";
import { Button } from "@/components/Button";
import { Container } from "@/components/Container";
import { CutoffTable } from "@/components/CutoffTable";
import { PageHeader } from "@/components/PageHeader";
import { PriceTable } from "@/components/PriceTable";
import { LIMITS } from "@/core/constants";
import { zoneFor } from "@/core/countries";
import { createHref, FEATURED_DESIGN_ID } from "@/content/designs";
import { CARRIER_DEADLINES } from "@/content/guides/posting-deadlines";
import { CARD_SIZE, CURRENCY_NOTE, DESTINATION_PRICES, priceFor } from "@/lib/display";
import { pageMetadata } from "@/lib/site";
import styles from "../content.module.css";

const priceTo = (key: string) => DESTINATION_PRICES.find((row) => row.key === key)!.price;
const byDestination = `${priceTo("US")} to the US, ${priceTo("GB")} to the UK, ${priceTo("europe")} to the rest of Europe and ${priceTo("world")} to the rest of the world`;

export const metadata = pageMetadata({
  title: "Prices and Christmas order-by dates",
  description: `Christmas postcards with postage and VAT: ${priceTo("US")} to the US, ${priceTo("GB")} to the UK, ${priceTo("europe")} to Europe, ${priceTo("world")} elsewhere. Order-by dates by country.`,
  path: "/pricing",
});

export default function PricingPage() {
  return (
    <>
      <PageHeader
        title="Prices and order-by dates"
        lead={`One price per card, including printing, postage and VAT: ${byDestination}.`}
      />
      <Container className={styles.body}>
        <section aria-labelledby="prices" className={styles.split}>
          <div className={styles.splitCopy}>
            <h2 id="prices" className={styles.h2}>
              Price per card
            </h2>
            <ul className={styles.points}>
              <li>No shipping fee, no subscription, no minimum order.</li>
              <li>Every card is a classic postcard, landscape or portrait: {CARD_SIZE}.</li>
              <li>Up to {LIMITS.maxRecipients} recipients in one order.</li>
              <li>{CURRENCY_NOTE}</li>
              <li>In an order with cards to several countries, a card to the US costs {priceFor("EUR", zoneFor("US"))} and a card to the UK {priceFor("EUR", zoneFor("GB"))}.</li>
            </ul>
            <p>
              See how this compares: <Link href="/compare">postcard app prices compared</Link>, and what a stamp alone
              costs in <Link href="/postcard-stamp-prices">postcard stamp prices</Link>.
            </p>
          </div>
          <PriceTable />
        </section>

        <section id="order-by" aria-labelledby="dates" className={styles.split}>
          <div className={styles.splitCopy}>
            <h2 id="dates" className={styles.h2}>
              Order by these dates for Christmas
            </h2>
            <p>
              Order by 23:59 Polish time (CET) on the date for your recipient&apos;s country and the card will likely
              arrive before Christmas. Cards to the US are printed in the US and cards to the UK in the UK, so they
              go out in the local post. Everything else is printed in the Netherlands every working morning and
              posted the same day.
            </p>
            <p>After the date you can still order. The card may arrive after Christmas, just in time for New Year.</p>
            <p>
              {CARRIER_DEADLINES.length} national posts&apos; own Christmas dates are in{" "}
              <Link href="/christmas-mailing-deadlines">Christmas mailing deadlines</Link>, and each country has its own page under{" "}
              <Link href="/send-christmas-postcard-to">send a Christmas postcard abroad</Link>.
            </p>
          </div>
          <CutoffTable />
        </section>

        <div className={styles.cta}>
          <Button href={createHref(FEATURED_DESIGN_ID, "en")} size="lg">
            Start a card
          </Button>
        </div>
      </Container>
    </>
  );
}
