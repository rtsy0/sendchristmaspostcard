import Image from "next/image";
import type { ReactNode } from "react";
import type { PlaceholderMotif } from "@/content/designs";
import { MOTIF_STYLE, PlaceholderArt } from "./PlaceholderArt";
import { PostcardBack } from "./PostcardBack";
import styles from "./CardPreview.module.css";

export type CardPreviewProps = {
  /** Real card front (e.g. /designs/{id}.png). When absent, `motif` placeholder art is drawn. */
  src?: string;
  /** Describes the front for screen readers. */
  alt: string;
  /** Two-sided card: turns over on hover, or with the "Turn over" toggle, to show the back. */
  flip?: boolean;
  /** Placeholder art used until real thumbnails exist. */
  motif?: PlaceholderMotif;
  /** Greeting drawn on the placeholder art. */
  greeting?: string;
  /** Language of `greeting` (sets the `lang` attribute). */
  greetingLang?: string;
  /** Custom back side for `flip`; defaults to a sample message. */
  back?: ReactNode;
  /** Load eagerly (above the fold). */
  priority?: boolean;
  sizes?: string;
  className?: string;
};

function Front({ src, alt, motif, greeting, greetingLang, priority, sizes }: CardPreviewProps) {
  if (src) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes ?? "(max-width: 700px) 90vw, 420px"}
        priority={priority}
        className={styles.img}
      />
    );
  }
  const style = motif ? MOTIF_STYLE[motif] : MOTIF_STYLE["gold-on-green"];
  return (
    <div className={styles.placeholder} role="img" aria-label={alt}>
      <PlaceholderArt motif={motif ?? "gold-on-green"} />
      {greeting && (
        <span className={styles.greeting} data-pos={style.greetingPos} style={{ color: style.greetingColor }} lang={greetingLang}>
          {greeting}
        </span>
      )}
    </div>
  );
}

/** A postcard at A6 proportions with real card-stock edges and shadow. */
export function CardPreview(props: CardPreviewProps) {
  const { flip, back, className } = props;
  if (!flip) {
    return (
      <div className={`${styles.card} ${className ?? ""}`}>
        <Front {...props} />
      </div>
    );
  }
  return (
    <div className={`${styles.flipper} ${className ?? ""}`}>
      <input type="checkbox" className={styles.toggle} aria-label="Turn the card over" />
      <div className={styles.inner}>
        <div className={`${styles.card} ${styles.face}`}>
          <Front {...props} />
        </div>
        <div className={`${styles.card} ${styles.face} ${styles.backFace}`} aria-hidden="true">
          {back ?? <PostcardBack />}
        </div>
      </div>
    </div>
  );
}
