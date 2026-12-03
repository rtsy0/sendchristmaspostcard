/** Christmas order-by dates and print-run timing. Pure; `now` is always passed in. */
import {
  CUTOFF_RULES,
  EUROPE_COUNTRIES,
  LOCAL_CUTOFF_RULES,
  PRINT_RUN_LOCAL_TIME,
  PRINT_RUN_TZ,
  type ProviderName,
} from "./constants";
import { assertShippable } from "./countries";

const CUTOFF_TZ = "Europe/Warsaw";
const EUROPE = new Set<string>(EUROPE_COUNTRIES);

type LocalDateTime = { y: number; m: number; d: number; h: number; mi: number; s: number };

/** Wall-clock fields of `instant` in `timeZone`. */
function localParts(instant: Date, timeZone: string): LocalDateTime {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), mi: get("minute"), s: get("second") };
}

/** UTC instant for a wall-clock time in `timeZone` (DST-safe for non-gap times). */
export function zonedTimeToUtc(t: LocalDateTime, timeZone: string): Date {
  const asUtc = Date.UTC(t.y, t.m - 1, t.d, t.h, t.mi, t.s);
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const p = localParts(new Date(guess), timeZone);
    const offset = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - guess;
    guess = asUtc - offset;
  }
  return new Date(guess);
}

function ruleFor(country: string, provider: ProviderName) {
  const code = country.trim().toUpperCase();
  if (provider !== "printone") {
    const local = LOCAL_CUTOFF_RULES[provider].find((r) => r.countries.includes(code));
    if (local) return local;
  }
  const explicit = CUTOFF_RULES.find((r) => Array.isArray(r.countries) && r.countries.includes(code));
  if (explicit) return explicit;
  const fallback = EUROPE.has(code) ? "europe-rest" : "world-rest";
  const rule = CUTOFF_RULES.find((r) => r.countries === fallback);
  if (!rule) throw new Error(`CUTOFF_RULES is missing the ${fallback} rule`);
  return rule;
}

/**
 * Order-by instant (23:59:59 Europe/Warsaw on the rule's date) and delivery range for a destination.
 * A local provider (lob/stannp) uses LOCAL_CUTOFF_RULES when it has a rule for the country;
 * otherwise (and for the default "printone") the print.one CUTOFF_RULES apply.
 */
export function cutoffFor(
  country: string,
  provider: ProviderName = "printone",
): { orderBy: Date; deliveryDays: [number, number] } {
  assertShippable(country);
  const rule = ruleFor(country, provider);
  const [y, m, d] = rule.orderBy.split("-").map(Number);
  return {
    orderBy: zonedTimeToUtc({ y, m, d, h: 23, mi: 59, s: 59 }, CUTOFF_TZ),
    deliveryDays: [rule.deliveryDays[0], rule.deliveryDays[1]],
  };
}

/** Next Mon–Fri print run at PRINT_RUN_LOCAL_TIME in PRINT_RUN_TZ, strictly after `now`. Holidays are ignored. */
export function nextPrintRun(now: Date): Date {
  const [h, mi] = PRINT_RUN_LOCAL_TIME.split(":").map(Number);
  const today = localParts(now, PRINT_RUN_TZ);
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(Date.UTC(today.y, today.m - 1, today.d + offset));
    const weekday = day.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const run = zonedTimeToUtc(
      { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate(), h, mi, s: 0 },
      PRINT_RUN_TZ,
    );
    if (run.getTime() > now.getTime()) return run;
  }
  throw new Error("unreachable: no print run within a week");
}
