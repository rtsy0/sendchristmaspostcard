"use client";

import { useSyncExternalStore } from "react";
import styles from "./DaysLeft.module.css";

const DAY_MS = 86_400_000;

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

/** Minute-resolution clock so the snapshot is stable between renders. */
function getNow() {
  return Math.floor(Date.now() / 60_000) * 60_000;
}

function getServerNow() {
  return null;
}

/**
 * Client enhancement for the countdown chip: "13 days left", "Last day today" or nothing once the
 * date has passed. The server renders an invisible placeholder of the same width instead, so the
 * static text never depends on the clock and the chip doesn't wrap and push the page down on hydration.
 */
export function DaysLeft({ deadline, className }: { deadline: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getNow, getServerNow);
  if (now === null) {
    return <span className={`${className ?? ""} ${styles.placeholder}`.trim()} aria-hidden="true">00 days left</span>;
  }
  const ms = Date.parse(deadline) - now;
  if (ms <= 0) return null;
  const days = Math.floor(ms / DAY_MS);
  const text = days === 0 ? "last day today" : days === 1 ? "1 day left" : `${days} days left`;
  return <span className={className}>{text}</span>;
}
