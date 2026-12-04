/** Christmas order-by dates and print-run timing. Pure; `now` is always passed in. */
import {
  CUTOFF_RULES,
  EUROPE_COUNTRIES,
  LOCAL_CUTOFF_RULES,
  LOCAL_ROUTES,
  PRINT_SCHEDULES,
  type Format,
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

/**
 * The supplier a destination is planned for (LOCAL_ROUTES: US → Lob, GB → Stannp; otherwise print.one).
 * Customer-facing dates use this. Live routing (`routeFor`) also needs the supplier configured, and
 * falls back to print.one when it isn't.
 */
export function plannedProvider(country: string, format: Format = "a6"): ProviderName {
  const code = country.trim().toUpperCase();
  return LOCAL_ROUTES.find((r) => r.countries.includes(code) && r.formats.includes(format))?.provider ?? "printone";
}

export type ChristmasCutoff = {
  countries: string[] | "europe-rest" | "world-rest";
  provider: ProviderName;
  orderBy: string;
  deliveryDays: [number, number];
};

/**
 * The Christmas order-by table as customers should see it: each destination under the supplier that
 * prints it, latest order-by date first. A country on a local route leaves the print.one rows and
 * gets its supplier's row. `route` defaults to the planned routes.
 */
export function christmasCutoffs(route: (country: string) => ProviderName = plannedProvider): ChristmasCutoff[] {
  const local: ChristmasCutoff[] = LOCAL_ROUTES.flatMap(({ provider }) =>
    LOCAL_CUTOFF_RULES[provider].flatMap((rule) => {
      const countries = rule.countries.filter((c) => route(c) === provider);
      return countries.length ? [{ countries, provider, orderBy: rule.orderBy, deliveryDays: [...rule.deliveryDays] as [number, number] }] : [];
    }),
  );
  const routedLocally = new Set(local.flatMap((r) => r.countries as string[]));
  const explicit: ChristmasCutoff[] = [];
  const rest: ChristmasCutoff[] = [];
  for (const rule of CUTOFF_RULES) {
    const deliveryDays = [...rule.deliveryDays] as [number, number];
    if (typeof rule.countries === "string") {
      rest.push({ countries: rule.countries, provider: "printone", orderBy: rule.orderBy, deliveryDays });
      continue;
    }
    const countries = rule.countries.filter((c) => !routedLocally.has(c));
    if (countries.length) explicit.push({ countries, provider: "printone", orderBy: rule.orderBy, deliveryDays });
  }
  // Stable sort: on equal dates, named print.one countries come first, then local routes, then the rest.
  return [...explicit, ...local, ...rest].sort((a, b) => b.orderBy.localeCompare(a.orderBy));
}

/**
 * Next print run of `provider` strictly after `now` (see PRINT_SCHEDULES): the first working day
 * (no weekend, no supplier holiday) at or after `leadDays` from today, at the supplier's local cut-off.
 */
export function nextPrintRun(now: Date, provider: ProviderName = "printone"): Date {
  const { timeZone, time, leadDays, holidays } = PRINT_SCHEDULES[provider];
  const [h, mi] = time.split(":").map(Number);
  const today = localParts(now, timeZone);
  for (let offset = leadDays; offset <= leadDays + 14; offset++) {
    const day = new Date(Date.UTC(today.y, today.m - 1, today.d + offset));
    const weekday = day.getUTCDay();
    if (weekday === 0 || weekday === 6 || holidays.includes(day.toISOString().slice(0, 10))) continue;
    const run = zonedTimeToUtc(
      { y: day.getUTCFullYear(), m: day.getUTCMonth() + 1, d: day.getUTCDate(), h, mi, s: 0 },
      timeZone,
    );
    if (run.getTime() > now.getTime()) return run;
  }
  throw new Error(`unreachable: no ${provider} print run within two weeks`);
}

/** The print run by which cards to all of `providers` have been printed (print.one when the list is empty). */
export function nextPrintRunCovering(now: Date, providers: Iterable<ProviderName>): Date {
  const runs = [...new Set(providers)].map((p) => nextPrintRun(now, p).getTime());
  return runs.length ? new Date(Math.max(...runs)) : nextPrintRun(now);
}
