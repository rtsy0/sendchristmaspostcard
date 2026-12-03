"use client";

import { useSyncExternalStore } from "react";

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
 * date has passed. Renders nothing on the server, so the static text never depends on the clock.
 */
export function DaysLeft({ deadline, className }: { deadline: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getNow, getServerNow);
  if (now === null) return null;
  const ms = Date.parse(deadline) - now;
  if (ms <= 0) return null;
  const days = Math.floor(ms / DAY_MS);
  const text = days === 0 ? "last day today" : days === 1 ? "1 day left" : `${days} days left`;
  return <span className={className}>{text}</span>;
}
