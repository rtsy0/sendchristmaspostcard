"use client";

import Link from "next/link";
import { useState } from "react";
import { createHref, type GalleryDesign } from "@/content/designs";
import { CardPreview } from "./CardPreview";
import styles from "./DesignGallery.module.css";

export type GalleryLang = { code: string; name: string; englishName: string; greeting: string };

export type DesignGalleryProps = {
  designs: GalleryDesign[];
  langs: GalleryLang[];
  /** Real thumbnail per design id, when available. */
  thumbnails: Record<string, string | undefined>;
  initialLang?: string;
};

/**
 * The design grid with a greeting-language picker. Server-rendered in English; picking a
 * language rewrites the greetings and the /create links in the browser.
 */
export function DesignGallery({ designs, langs, thumbnails, initialLang = "en" }: DesignGalleryProps) {
  const [lang, setLang] = useState(initialLang);
  const current = langs.find((l) => l.code === lang) ?? langs[0];
  return (
    <div className={styles.gallery}>
      <fieldset className={styles.picker}>
        <legend className={styles.legend}>Greeting language</legend>
        <div className={styles.options}>
          {langs.map((l) => (
            <label key={l.code} className={styles.option} title={l.englishName}>
              <input
                type="radio"
                name="greeting-lang"
                value={l.code}
                checked={l.code === lang}
                onChange={() => setLang(l.code)}
              />
              <span lang={l.code}>{l.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <ul className={styles.grid}>
        {designs.map((d) => (
          <li key={d.id} className={styles.item}>
            <Link href={createHref(d.id, current.code)} className={styles.link}>
              <CardPreview
                src={thumbnails[d.id]}
                alt={`${d.name} postcard design`}
                motif={d.motif}
                greeting={current.greeting}
                greetingLang={current.code}
                sizes="(max-width: 640px) 90vw, (max-width: 1100px) 45vw, 340px"
              />
              <span className={styles.meta}>
                <span className={styles.name}>{d.name}</span>
                <span className={styles.desc}>{d.description}</span>
                <span className={styles.action}>Start with this design</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
