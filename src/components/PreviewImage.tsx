"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import styles from "./PreviewImage.module.css";

export type PreviewState = "loading" | "loaded" | "error";

export function nextPreviewState(state: PreviewState, event: "load" | "error" | "retry"): PreviewState {
  if (event === "retry") return "loading";
  if (state === "loaded") return state;
  return event === "load" ? "loaded" : "error";
}

export const retrySrc = (src: string, attempt: number) => (attempt > 0 ? `${src}?retry=${attempt}` : src);

type Props = { src: string; alt: string; width: number; height: number; priority?: boolean };

/**
 * A rendered card preview. It always reserves its final size and shows a skeleton until the image has
 * loaded (or an error with a retry), so a slow or failed fetch never looks like a blank white box.
 */
export function PreviewImage({ src, alt, width, height, priority }: Props) {
  const [state, setState] = useState<PreviewState>("loading");
  const [attempt, setAttempt] = useState(0);
  // The image can finish before hydration, so React never sees its load event. Check it once attached.
  const attach = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState((current) => nextPreviewState(current, img.naturalWidth > 0 ? "load" : "error"));
  }, []);
  return (
    <div className={styles.frame} style={{ aspectRatio: `${width} / ${height}` }} data-state={state}>
      <Image key={attempt} ref={attach} unoptimized src={retrySrc(src, attempt)} alt={alt} width={width} height={height} loading="eager"
        fetchPriority={priority ? "high" : "auto"} className={styles.image} onLoad={() => setState((current) => nextPreviewState(current, "load"))}
        onError={() => setState((current) => nextPreviewState(current, "error"))} />
      <noscript><style>{"[data-preview-skeleton]{display:none}"}</style></noscript>
      {state === "loading" && <div className={styles.skeleton} role="status" data-preview-skeleton=""><span>Rendering preview…</span></div>}
      {state === "error" && (
        <div className={styles.skeleton} role="alert" data-preview-skeleton="">
          <span>This preview could not be loaded.</span>
          <button type="button" onClick={() => { setAttempt((value) => value + 1); setState((current) => nextPreviewState(current, "retry")); }}>Retry</button>
        </div>
      )}
    </div>
  );
}
