import { notFound } from "next/navigation";
import { Button } from "@/components/Button";
import { CardPreview } from "@/components/CardPreview";
import { PageHeader } from "@/components/PageHeader";
import { Section } from "@/components/Section";
import { designThumbnail } from "@/content/designs";
import { localizedCopy } from "@/content/i18n";
import { languageAlternates, localizedPath, LOCALIZED_ROUTES } from "@/content/i18n/routes";
import { cutoffFor, plannedProvider } from "@/core/cutoffs";
import { cardPriceTo } from "@/lib/display";
import { pageMetadata } from "@/lib/site";
import styles from "./locale.module.css";

export const instant = false;
const featured = ["gilded-greeting", "village-dusk", "robin"];

export function generateStaticParams() {
  return LOCALIZED_ROUTES.map(({ lang, slug }) => ({ lang, slug }));
}

function findRoute(params: { lang: string; slug: string }) {
  return LOCALIZED_ROUTES.find(({ lang, slug }) => lang === params.lang && slug === params.slug);
}

export async function generateMetadata({ params }: PageProps<"/[lang]/[slug]">) {
  const route = findRoute(await params);
  if (!route) return {};
  const copy = localizedCopy[route.lang];
  const metadata = pageMetadata({ title: copy.title, description: copy.lead, path: localizedPath(route.lang) });
  return {
    ...metadata,
    alternates: { ...metadata.alternates, languages: languageAlternates() },
    openGraph: { ...metadata.openGraph, locale: route.locale.replace("-", "_") },
  };
}

export default async function LocalizedLanding({ params }: PageProps<"/[lang]/[slug]">) {
  const route = findRoute(await params);
  if (!route) notFound();
  const copy = localizedCopy[route.lang];
  // A card to the page's country, in the currency its destination decides (euros for every localized page).
  const { price } = cardPriceTo(route.country, route.locale);
  const deadline = new Intl.DateTimeFormat(route.locale, { month: "long", day: "numeric", timeZone: "Europe/Warsaw" })
    .format(cutoffFor(route.country, plannedProvider(route.country)).orderBy);
  return (
    <>
      <PageHeader title={copy.title} lead={copy.lead}>
        <p><strong>{copy.price} · {price}</strong></p>
        <Button href={`/create?lang=${route.lang}`} size="lg">{copy.action}</Button>
      </PageHeader>
      <Section labelledBy="local-designs" tone="bright">
        <h2 id="local-designs">{copy.designs}</h2>
        <div className={styles.designs}>
          {featured.map((id) => (
            <a key={id} href={`/create?design=${id}&lang=${route.lang}`} aria-label={copy.action}>
              <CardPreview src={designThumbnail(id, route.lang)} alt="" />
            </a>
          ))}
        </div>
        <p className={styles.cutoff}>{copy.cutoff} <strong>{deadline}, 23:59 CET.</strong></p>
      </Section>
      <Section labelledBy="local-faq" width="narrow">
        <h2 id="local-faq">{copy.faqTitle}</h2>
        <div className={styles.questions}>
          {copy.faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
        </div>
      </Section>
    </>
  );
}
