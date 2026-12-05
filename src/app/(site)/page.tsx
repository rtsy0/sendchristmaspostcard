import { headers } from "next/headers";
import Link from "next/link";
import { GREETINGS, LANGS } from "@/core/constants";
import { Button } from "@/components/Button";
import { CardPreview } from "@/components/CardPreview";
import { Container } from "@/components/Container";
import { CountdownChip } from "@/components/CountdownChip";
import { CutoffTable } from "@/components/CutoffTable";
import { DesignGallery, type GalleryLang } from "@/components/DesignGallery";
import { FaqList } from "@/components/FaqList";
import { JsonLd } from "@/components/JsonLd";
import { Postmark } from "@/components/Postmark";
import { PriceCompareTable } from "@/components/PriceCompareTable";
import { Section } from "@/components/Section";
import { createHref, designThumbnail, FEATURED_DESIGN_ID } from "@/content/designs";
import { comparedServiceCount, ourOffer } from "@/content/guides/compare";
import { faq } from "@/content/faq";
import { languageAlternates } from "@/content/i18n/routes";
import { agentSurfaces, hero, steps } from "@/content/site";
import { designs } from "@/designs/registry";
import { englishLanguageName, FROM_PRICE, HEADLINE_CUTOFF, homepageCutoffRows, nativeLanguageName, shortDate } from "@/lib/display";
import { pageMetadata, SITE_URL } from "@/lib/site";
import { productJsonLd, serviceJsonLd } from "@/server/seo/jsonld";
import { DESIGNS_HUB_PATH, designGuidePath } from "@/content/guides/designs";
import styles from "./page.module.css";

const homeMetadata = pageMetadata({
  title: "Send Christmas Postcard: real postcards, printed and posted worldwide",
  description: `Send a printed Christmas postcard abroad from ${FROM_PRICE}, postage included. Choose an original design or your own photo, then preview both sides.`,
  path: "/",
  absoluteTitle: true,
});
export const metadata = { ...homeMetadata, alternates: { ...homeMetadata.alternates, languages: languageAlternates() } };

const galleryLangs: GalleryLang[] = LANGS.map((code) => ({
  code,
  name: nativeLanguageName(code),
  englishName: englishLanguageName(code),
  greeting: GREETINGS[code].short,
}));

const galleryDesigns = designs.filter(({ kind }) => kind === "design")
  .map(({ id, name, description }) => ({ id, name, description }));
const byId = Object.fromEntries(galleryDesigns.map((d) => [d.id, d]));
const featured = byId[FEATURED_DESIGN_ID];
const second = byId["village-dusk"] ?? galleryDesigns[1];
const third = byId["robin"] ?? galleryDesigns[2];

const FAQ_ON_LANDING = [0, 1, 3, 4, 5, 7].map((i) => faq[i]).filter(Boolean);

export default async function LandingPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <JsonLd data={serviceJsonLd()} nonce={nonce} />
      {galleryDesigns.map((design) => (
        <JsonLd key={design.id} data={productJsonLd({ ...design, thumbnailUrl: designThumbnail(design.id), url: designGuidePath(design.id) })} nonce={nonce} />
      ))}
      <section className={styles.hero} aria-labelledby="hero-title">
        <Container width="wide" className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <h1 id="hero-title" className={styles.heroTitle}>
              {hero.title}
            </h1>
            <p className={styles.heroLead}>{hero.lead}</p>
            <p className={styles.heroPrice}>{hero.price}</p>
            <div className={styles.heroActions}>
              <Button href={createHref(featured.id, "en")} size="lg">
                Start a card
              </Button>
              <Button href="#designs" variant="secondary" onDark size="lg">
                See all designs
              </Button>
            </div>
            <CountdownChip />
          </div>

          <div className={styles.stage}>
            <div className={`${styles.deal} ${styles.dealBack}`}>
              <CardPreview
                src={designThumbnail(second.id, "de")}
                alt={`${second.name} postcard design — ${GREETINGS.de.short}`}
                priority
              />
            </div>
            <div className={`${styles.deal} ${styles.dealSide}`}>
              <CardPreview
                src={designThumbnail(third.id, "pl")}
                alt={`${third.name} postcard design — ${GREETINGS.pl.short}`}
              />
            </div>
            <div className={`${styles.deal} ${styles.dealFront}`}>
              <CardPreview
                flip
                src={designThumbnail(featured.id)}
                alt={`${featured.name} postcard design, front`}
                priority
              />
              <p className={styles.flipHint}>Hover or tap to turn it over</p>
            </div>
            <Postmark
              className={styles.postmark}
              ring="SEND CHRISTMAS POSTCARD ✶ WORLDWIDE ✶ "
              lines={["from", FROM_PRICE, "postage included"]}
              color="#e7cf95"
              size={150}
            />
          </div>
        </Container>
      </section>

      <Section labelledBy="how-title" className={styles.how}>
        <h2 id="how-title" className={styles.h2}>
          Three steps, about two minutes
        </h2>
        <ol className={styles.steps}>
          {steps.map((s, i) => (
            <li key={s.title} className={styles.step}>
              <span className={styles.stepNum} aria-hidden="true">
                {i + 1}
              </span>
              <h3 className={styles.stepTitle}>{s.title}</h3>
              <p className={styles.stepBody}>{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section tone="mist" labelledBy="dates-title" airmail>
        <div className={styles.dates}>
          <div className={styles.datesCopy}>
            <h2 id="dates-title" className={styles.h2}>
              Post it in time for Christmas
            </h2>
            <p className={styles.sectionLead}>
              Order by 23:59 Polish time on the date for your recipient&apos;s country and the card will likely arrive
              before Christmas. Dates differ by destination because a card is printed in the US, the UK or the Netherlands, depending on where it is going. Later orders still go out, just in time for New Year.
            </p>
            <CountdownChip tone="dark" />
          </div>
          <CutoffTable rows={homepageCutoffRows()} />
        </div>
      </Section>

      <Section labelledBy="compare-title">
        <div className={styles.dates}>
          <div className={styles.datesCopy}>
            <h2 id="compare-title" className={styles.h2}>
              One card, one price, postage included
            </h2>
            <p className={styles.sectionLead}>
              {FROM_PRICE} for a card to anywhere in Europe and {ourOffer("uk").price} to the UK, with printing, postage
              and VAT. No membership, credits or account. Memberships, volume discounts and several US services can cost
              less, and we list those too.
            </p>
            <Link href="/compare">Compare all {comparedServiceCount()} services we checked</Link>
          </div>
          <PriceCompareTable />
        </div>
      </Section>

      <Section id="designs" tone="bright" labelledBy="designs-title" width="wide">
        <div className={styles.sectionHead}>
          <h2 id="designs-title" className={styles.h2}>
            Twelve designs, eleven languages
          </h2>
          <p className={styles.sectionLead}>
            Every design is drawn by us and printed on thick card. Choose the greeting language, then pick a front. You
            can also use your own photo.
          </p>
          <Link href={DESIGNS_HUB_PATH}>See every design up close</Link>
        </div>
        <DesignGallery designs={galleryDesigns} langs={galleryLangs} />
      </Section>

      <Section tone="pine" labelledBy="agents-title" className={styles.agents}>
        <div className={styles.agentsGrid}>
          <div>
            <h2 id="agents-title" className={styles.h2}>
              Built for AI agents
            </h2>
            <p className={styles.sectionLead}>
              Ask your assistant to send a card and it can do the whole order: pick a design, check the price and
              delivery date, show you both sides, then hand you a payment link. Nothing is paid without your
              confirmation.
            </p>
            <ul className={styles.surfaces}>
              {agentSurfaces.map((s) => (
                <li key={s.name}>
                  <h3 className={styles.surfaceName}>{s.name}</h3>
                  <code className={styles.surfacePath}>{s.path}</code>
                  <p>{s.body}</p>
                </li>
              ))}
            </ul>
            <Button href="/agents" variant="secondary" onDark>
              Read the agent guide
            </Button>
          </div>
          <figure className={styles.transcript}>
            <figcaption className={styles.transcriptCaption}>Connect an MCP client</figcaption>
            <pre className={styles.cmd}>
              <code>claude mcp add --transport http postcards {SITE_URL}/mcp</code>
            </pre>
            <ol className={styles.chat}>
              <li className={styles.you}>Send Oma in Munich a Christmas card from all of us.</li>
              <li className={styles.tool}>
                <code>quote_postcard</code> Germany: {FROM_PRICE}, order by {shortDate(HEADLINE_CUTOFF.orderBy)}
              </li>
              <li className={styles.tool}>
                <code>prepare_postcard</code> front and back previews ready
              </li>
              <li className={styles.agent}>
                Here are both sides. It costs {FROM_PRICE} and will likely arrive before Christmas. Shall I open the
                payment page?
              </li>
            </ol>
          </figure>
        </div>
      </Section>

      <Section id="faq" labelledBy="faq-title">
        <div className={styles.faqGrid}>
          <div className={styles.faqHead}>
            <h2 id="faq-title" className={styles.h2}>
              Questions
            </h2>
            <p className={styles.sectionLead}>
              Prices, dates, refunds and what happens to your data.{" "}
              <Link href="/faq">See all questions</Link>
            </p>
          </div>
          <FaqList items={FAQ_ON_LANDING} />
        </div>
      </Section>
    </>
  );
}
