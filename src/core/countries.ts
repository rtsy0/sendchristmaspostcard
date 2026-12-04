/** Country codes, zones and address rules. Pure. */
import { BLOCKED_COUNTRIES, EUROPE_COUNTRIES, type Zone } from "./constants";
import { AppError } from "@/server/contracts";

/** ISO 3166-1 alpha-2 (officially assigned) plus XK (Kosovo, user-assigned but universally used by carriers). */
const ISO_CODES = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT " +
  "MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG " +
  "UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK"
).split(" ");

const VALID = new Set(ISO_CODES);
const BLOCKED = new Set<string>(BLOCKED_COUNTRIES);
const EUROPE = new Set<string>(EUROPE_COUNTRIES);

/** Countries that require a state/province/region line. */
const STATE_REQUIRED = new Set(["US", "CA", "AU"]);

/**
 * Countries without a (mandatory) postal-code system. Sources: UPU / Google libaddressinput.
 * IE: Eircode exists but is optional for delivery; HK and MO have no postal codes.
 */
const NO_POSTAL_CODE = new Set(
  (
    "AE AG AO AW BF BI BJ BO BQ BS BW BZ CD CF CG CI CK CM CW DJ DM ER FJ GA GD GH GM GQ GY HK HM IE JM KI KM KN KP " +
    "LC ML MO MR MS MW NR NU QA RW SB SC SL SR SS ST SX SY TD TF TG TK TL TO TT TV UG VU YE ZW"
  ).split(" "),
);

const normalize = (code: string) => code.trim().toUpperCase();

export function isValidCountry(code: string): boolean {
  return VALID.has(normalize(code));
}

/** Throws `country_not_supported` for blocked or unknown ISO codes. */
export function assertShippable(country: string): void {
  const code = normalize(country);
  if (!VALID.has(code)) {
    throw new AppError("country_not_supported", `"${country}" is not a known ISO 3166-1 alpha-2 country code.`, {
      status: 422,
      field: "country",
      hint: "Use a two-letter country code such as DE, US or GB.",
    });
  }
  if (BLOCKED.has(code)) {
    throw new AppError("country_not_supported", `We cannot ship postcards to ${COUNTRY_NAMES[code] ?? code}.`, {
      status: 422,
      field: "country",
      hint: "Postal service to this country is suspended or sanctioned.",
    });
  }
}

/** `europe` for EUROPE_COUNTRIES, otherwise `world`. Does not check shippability. */
export function zoneFor(country: string): Zone {
  return EUROPE.has(normalize(country)) ? "europe" : "world";
}

export function addressRequirements(country: string): { postalCode: boolean; state: boolean } {
  const code = normalize(country);
  return { postalCode: !NO_POSTAL_CODE.has(code), state: STATE_REQUIRED.has(code) };
}

/** English country names for every valid code (including blocked ones; filter with BLOCKED_COUNTRIES for pickers). */
export const COUNTRY_NAMES: Record<string, string> = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });
  const out: Record<string, string> = {};
  for (const code of ISO_CODES) out[code] = names.of(code) ?? code;
  return out;
})();
