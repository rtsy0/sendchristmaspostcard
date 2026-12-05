import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/Button";
import { Container } from "@/components/Container";
import { FaqList } from "@/components/FaqList";
import { JsonLd } from "@/components/JsonLd";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { guideCrumbs, relatedTitle, type Guide } from "@/content/guides";
import { longDate } from "@/lib/display";
import { guideJsonLd, productJsonLd } from "@/server/seo/jsonld";
import styles from "./GuidePage.module.css";

/** One guide, rendered from the same data as its markdown twin. */
export function GuidePage({ guide, nonce }: { guide: Guide; nonce?: string }) {
  const crumbs = guideCrumbs(guide);
  return (
    <>
      <JsonLd data={guideJsonLd({ ...guide, crumbs })} nonce={nonce} />
      {guide.product && <JsonLd data={productJsonLd({ ...guide.product, url: guide.path })} nonce={nonce} />}
      <PageHeader title={guide.title} lead={guide.lead}>
        {guide.cta && (
          <div className={styles.headerAction}>
            <Button href={guide.cta.href} size="lg">{guide.cta.label}</Button>
          </div>
        )}
      </PageHeader>
      <Container width="narrow" className={styles.body}>
        <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <ol>
            {crumbs.map((crumb, i) => (
              <li key={crumb.path}>
                {i < crumbs.length - 1 ? <Link href={crumb.path}>{crumb.name}</Link> : <span aria-current="page">{crumb.name}</span>}
              </li>
            ))}
          </ol>
        </nav>
        {guide.image && (
          <figure className={styles.figure}>
            <Image src={guide.image.src} alt={guide.image.alt} width={guide.image.width} height={guide.image.height} priority sizes="(max-width: 760px) 100vw, 720px" />
          </figure>
        )}
        <Prose markdown={guide.body} />
        {guide.gallery?.length ? (
          <ul className={styles.gallery} aria-label="Designs">
            {guide.gallery.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={styles.galleryLink}>
                  <Image src={item.image.src} alt={item.image.alt} width={item.image.width} height={item.image.height} sizes="(max-width: 560px) 100vw, 240px" />
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {guide.faq?.length ? (
          <section className={styles.section} aria-labelledby="guide-faq">
            <h2 id="guide-faq">Frequently asked questions</h2>
            <FaqList items={guide.faq.map(([q, a]) => ({ q, a }))} />
          </section>
        ) : null}
        {guide.sources?.length ? (
          <section className={styles.section} aria-labelledby="guide-sources">
            <h2 id="guide-sources">Sources</h2>
            <ul className={styles.sources}>
              {guide.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} rel="noopener">{source.label}</a>, checked {longDate(source.checked)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {guide.cta && (
          <div className={styles.cta}>
            <Button href={guide.cta.href} size="lg">{guide.cta.label}</Button>
          </div>
        )}
        {guide.related?.length ? (
          <section className={styles.section} aria-labelledby="guide-related">
            <h2 id="guide-related">See also</h2>
            <ul className={styles.related}>
              {guide.related.map((path) => (
                <li key={path}><Link href={path}>{relatedTitle(path)}</Link></li>
              ))}
            </ul>
          </section>
        ) : null}
        <p className={styles.updated}>Last checked <time dateTime={guide.updated}>{longDate(guide.updated)}</time>.</p>
      </Container>
    </>
  );
}

