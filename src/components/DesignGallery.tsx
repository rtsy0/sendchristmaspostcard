"use client";

import Link from "next/link";
import { useState } from "react";
import { createHref, designThumbnail, type GalleryDesign } from "@/content/designs";
import type { Lang } from "@/core/constants";
import { CardPreview } from "./CardPreview";
import styles from "./DesignGallery.module.css";

export type GalleryLang = { code: Lang; name: string; englishName: string; greeting: string };

export type DesignGalleryProps = {
  designs: GalleryDesign[];
  langs: GalleryLang[];
  initialLang?: Lang;
};

/**
 * The design grid with a greeting-language picker. Server-rendered in English; picking a
 * language rewrites the greetings and the /create links in the browser.
 */
export function DesignGallery({ designs, langs, initialLang = "en" }: DesignGalleryProps) {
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
                src={designThumbnail(d.id, current.code)}
                alt={`${d.name} postcard design — ${current.greeting}`}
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
