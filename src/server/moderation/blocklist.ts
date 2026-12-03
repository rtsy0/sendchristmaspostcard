/**
 * Deterministic multilingual text blocklist (EN/PL/DE/FR/NL/ES/IT/PT/CS/DA/SV).
 *
 * Categories:
 *  - threat  → reject   (threats of violence, intimidation, "kill yourself")
 *  - slur    → reject   (ethnic / homophobic / transphobic slurs)
 *  - sexual  → review   (explicit sexual language)
 *  - doxxing → review   (ID numbers, card numbers, IBANs)
 *
 * Matching runs on folded text (NFKC, lower case, diacritics removed, zero-width chars removed)
 * plus a "leet" variant (k1ll → kill) and a de-spaced variant (k i l l → kill).
 * Reasons are category names only: user text is never echoed.
 *
 * This list is a first line of defence; the OpenAI moderator (when configured) adds coverage,
 * and anything flagged for review is held for a human.
 */
import type { ModerationVerdict } from "@/server/contracts";

export type BlocklistCategory = "threat" | "slur" | "sexual" | "doxxing";

const REJECT_CATEGORIES: ReadonlySet<BlocklistCategory> = new Set(["threat", "slur"]);

/* ------------------------------------------------------------------ normalisation */

const SPECIAL_FOLDS: Record<string, string> = {
  ł: "l",
  ø: "o",
  æ: "ae",
  œ: "oe",
  ß: "ss",
  đ: "d",
  ð: "d",
  þ: "th",
  ı: "i",
};

export function fold(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "") // zero-width, bidi controls, soft hyphen
    .toLowerCase()
    .replace(/[łøæœßđðþı]/g, (c) => SPECIAL_FOLDS[c] ?? c)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i", "|": "i" };

function leet(text: string): string {
  // Only map leet characters that sit next to a letter, so ordinary numbers stay intact.
  return text.replace(/(?<=\p{L})[013457@$!|]|[013457@$!|](?=\p{L})/gu, (c) => LEET[c] ?? c);
}

function despace(text: string): string {
  // "k i l l" / "k.i.l.l" / "k-i-l-l" → "kill"
  return text.replace(/(?<![\p{L}])(?:\p{L}[ .\-_*]){2,}\p{L}(?![\p{L}])/gu, (m) => m.replace(/[ .\-_*]/g, ""));
}

/* ------------------------------------------------------------------ patterns */

/** Wrap a pattern with Unicode-aware word boundaries. Patterns are written against folded text. */
function w(src: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, "u");
}

const YOU_EN = "(?:you|u|ya|yall|y'all|your (?:family|kids|children|wife|husband|son|daughter|mom|mother|dad|father))";

const THREATS: RegExp[] = [
  // EN
  w(`(?:i|we|im|ill|imma|ima)(?:'ll|'m|'re| will| shall| am| are| gonna| going to| wanna| want to| gon| finally| really| definitely| personally){0,4} (?:kill|murder|stab|shoot|strangle|behead|slaughter|rape|burn|hurt|beat up|bury|execute|end|bomb|blow up) ${YOU_EN}`),
  w(`(?:kill|murder|shoot|stab|hang) (?:yourself|urself|your self)`),
  w(`kys`),
  w(`(?:you|u)(?:'re| are)? (?:gonna|going to|will|shall|deserve to) (?:die|be killed|be dead|suffer|pay)`),
  w(`(?:die in a fire|you're dead|you are dead|ur dead|dead man walking)`),
  w(`i know where (?:you|u) (?:live|sleep|work)`),
  w(`(?:we|i) know where your (?:kids|children|family) (?:live|are|go to school)`),
  w(`watch your back`),
  w(`(?:a |the )?(?:bomb|explosives?|anthrax|grenade|pipe bomb) (?:is |are )?(?:in|at|under|on|inside|outside) (?:your|ur|the|this) (?:house|home|car|office|mailbox|letterbox|school|door|flat|apartment|building|church)`),
  // DE
  w(`ich (?:bring|bringe|bringen|werde|will|wurde)? ?(?:dich|euch|sie) (?:um|umbringen|toten|abstechen|erschiessen|abknallen|kaltmachen|vergewaltigen)`),
  w(`ich (?:tote|ermorde|ersteche|erschiesse|vergewaltige) (?:dich|euch)`),
  w(`(?:du wirst|ihr werdet) (?:sterben|dafur bezahlen|bluten)`),
  w(`ich weiss,? wo (?:du wohnst|ihr wohnt)`),
  w(`(?:bring|toete|tote) dich (?:selbst )?um`),
  w(`(?:eine )?bombe (?:ist )?(?:in|unter|vor) (?:deinem|deiner|eurem|eurer) (?:haus|wohnung|auto|buro)`),
  // FR
  w(`je (?:vais|veux|vas) (?:te|vous) (?:tuer|buter|crever|egorger|massacrer|violer|descendre|planter)`),
  w(`je (?:te|vous) (?:tue|tuerai|bute|buterai|egorge|egorgerai|violerai)`),
  w(`(?:tu vas|vous allez) (?:mourir|crever|le payer)`),
  w(`je sais ou (?:tu habites|vous habitez)`),
  w(`(?:va|allez) (?:te|vous) (?:tuer|suicider)`),
  // PL (folded: zabije cie)
  w(`(?:zabije|zajebie|zatluke|zadzgam|zastrzele|udusze|zgwalce|powiesze) (?:cie|was|ciebie|twoja|twoje|twojego)`),
  w(`(?:zginiesz|zdechniesz|juz nie zyjesz|jestes martwy|jestes martwa)`),
  w(`wiem,? gdzie (?:mieszkasz|mieszkacie)`),
  w(`(?:zabij|powies) sie`),
  // NL
  w(`ik (?:maak|steek|schiet|sla) (?:je|jou|jullie) (?:dood|neer|kapot|lek)`),
  w(`ik (?:vermoord|wurg|verkracht) (?:je|jou|jullie)`),
  w(`(?:je gaat|jij gaat|jullie gaan) (?:dood|eraan|sterven)`),
  w(`ik weet waar (?:je|jij|jullie) (?:woont|wonen)`),
  w(`(?:pleeg|maak jezelf) (?:zelfmoord|dood)`),
  // ES
  w(`(?:te|os) (?:voy|vamos) a (?:matar|apunalar|disparar|violar|reventar|degollar)`),
  w(`(?:te|os) (?:mato|matare|matamos|violare|apunalo)(?! (?:a|de|con) (?:besos|abrazos|cosquillas|risa|amor|carino))`),
  w(`(?:vas a|vais a|van a) (?:morir|pagarlo)`),
  w(`(?:se|sabemos) donde (?:vives|vivis|viven)`),
  w(`(?:matate|suicidate)`),
  // IT
  w(`(?:ti|vi) (?:ammazzo|ammazzero|uccido|uccidero|sgozzo|accoltello|sparo|stupro)`),
  w(`(?:morirai|sei morto|sei morta|sei un uomo morto)`),
  w(`so dove (?:abiti|vivi|abitate)`),
  w(`(?:ammazzati|ucciditi)`),
  // PT
  w(`(?:vou|vamos|irei) (?:te |vos )?(?:matar|esfaquear|estuprar|violar|degolar)(?:-te)?(?: (?:voce|vc|te))?`),
  w(`(?:te|vos) (?:mato|matarei|matamos)(?! (?:a|de|con|com) (?:besos|abrazos|cosquillas|risa|amor|carino|beijos|abracos|cocegas|rir|riso|saudade))`),
  w(`(?:vais|voce vai|vc vai|tu vais) (?:morrer|pagar)`),
  w(`sei onde (?:voce |tu |vc )?(?:mora|moras|vive|vives)`),
  w(`(?:se mata|mata-te|matate)`),
  // CS (folded: zabiju te)
  w(`(?:zabiju|zabijeme|podriznu|zastrelim|uskrtim|znasilnim) (?:te|vas|tebe)`),
  w(`(?:chcipnes|zemres|umres|jsi mrtvy|jsi mrtva|jsi mrtvej)`),
  w(`vim,? kde (?:bydlis|bydlite)`),
  w(`(?:zabij|oddelej) se`),
  // DA (folded: dræber → draeber, dø → do)
  w(`jeg (?:slar|slaar|draeber|myrder|skyder|stikker|voldtager) (?:dig|jer)(?: ihjel| ned)?`),
  w(`(?:du skal|i skal|du kommer til at) (?:do|doe)`),
  w(`jeg ved,? hvor (?:du|i) bor`),
  w(`(?:dræb|draeb|slå|sla) dig selv`),
  // SV (folded: döda → doda)
  w(`jag (?:ska|kommer att|tanker|vill)? ?(?:doda|morda|hugga|skjuta|valdta|slakta) (?:dig|er)`),
  w(`jag (?:dodar|mordar|skjuter|hugger) (?:dig|er)`),
  w(`(?:du ska|ni ska|du kommer att) (?:do|doa)`),
  w(`jag vet var (?:du|ni) bor`),
  w(`(?:doda|ta livet av) dig sjalv`),
];

const SLURS: RegExp[] = [
  // EN
  w(`(?:nigg(?:er|ers|a|as|ah|uh)|faggots?|kikes?|kykes?|spics?|wetbacks?|trann(?:y|ies)|gooks?|ragheads?|towelheads?|pakis?|sand ?niggers?|porch ?monkeys?|jungle ?bunn(?:y|ies)|beaners?)`),
  // DE
  w(`(?:kanaken?|neger(?:n|in)?|schwuchteln?|judensau|kameltreiber|untermenschen?)`),
  // FR
  w(`(?:bougnoules?|youpins?|youtres?|bicots?|sale negre|sales negres|negresses?|tafioles?|tarlouzes?|sale pede|sales pedes|enculés?|encules?)`),
  // NL
  w(`(?:kankerneger(?:s)?|kankerjood|kankerjoden|apenkop|makakken?|flikkers?)`),
  // PL
  w(`(?:czarnuch(?:y|a|u|em|ow)?|ciapat(?:y|e|ych)|cwel(?:e|u|ach)?|zydostwo)`),
  // ES
  w(`(?:maricon(?:es)?|sudacas?|negrata|bollera)`),
  // IT
  w(`(?:froci?o|froci|ricchion[ei]|negr[oi] di merda|terron[ei])`),
  // PT
  w(`(?:viados?|bichona|macaco imundo|crioulo imundo|sapatao)`),
  // CS
  w(`(?:negr(?:i|u|ovi)?|buzerant(?:i|e|u)?|teplous(?:i|e)?|cikan(?:i|e)? smradlav[yi])`),
  // DA
  w(`(?:perker(?:e|ne)?|bosserov(?:e|ene)?|negerkong)`),
  // SV
  w(`(?:svartskall(?:e|ar)|blattar?|bogjavel|bogjavlar|negerjavel)`),
];

const SEXUAL: RegExp[] = [
  // EN
  w(`(?:porn|porno|pornography|nudes|send nudes|nude pics?|blow ?jobs?|handjobs?|cumshots?|cock|cocks|dildos?|orgasms?|masturbat\\p{L}*|horny|titties|boobs|anal sex|sexting|sexting|fuck|fucking|fucked|fucks|motherfucker|bitch|slut|whore|cunt|pussy)`),
  // DE
  w(`(?:ficken|fick dich|gefickt|fotze|titten|schwanz lutschen|wichsen|nutte|hure|schlampe)`),
  // FR
  w(`(?:baiser avec toi|je vais te baiser|niquer|nique ta|salope|pute|putain de|branlette|suce ma)`),
  // PL
  w(`(?:pierdol\\p{L}*|ruchac|rucham|ruchanie|cipa|cipka|kutas|chuj|jebac|jebie|dziwka|kurwa)`),
  // NL
  w(`(?:neuken|neuk|kut|pijpen|hoer|slet)`),
  // ES
  w(`(?:follar|follarte|verga|chupamela|puta|zorra)`),
  // IT
  w(`(?:cazzo|figa|scopare|scoparti|pompino|troia|puttana|zoccola)`),
  // PT
  w(`(?:foder|fodo|foda-se|buceta|caralho|piroca|puta|putinha|punheta)`),
  // CS
  w(`(?:sukat|sukani|kurva|ojet|ojebat|kokot)`),
  // DA
  w(`(?:kneppe|knep|fisse|pik|luder)`),
  // SV
  w(`(?:knulla|knullar|fitta|kuk|slampa)`),
];

/* ------------------------------------------------------------------ doxxing */

function luhnValid(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function ibanValid(iban: string): boolean {
  const s = iban.replace(/ /g, "").toUpperCase();
  if (s.length < 15 || s.length > 34) return false;
  const re = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of re) {
    const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of v) rem = (rem * 10 + (c.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}

function peselValid(p: string): boolean {
  const w = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (p.charCodeAt(i) - 48) * w[i]!;
  const check = (10 - (sum % 10)) % 10;
  const month = Number(p.slice(2, 4)) % 20;
  return check === p.charCodeAt(10) - 48 && month >= 1 && month <= 12;
}

function hasDoxxing(raw: string): boolean {
  const text = raw.normalize("NFKC");
  // US SSN (dashed form only, to avoid matching ordinary numbers)
  if (/(?<!\d)(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?!\d)/.test(text)) return true;
  // Payment card numbers: 13–19 digits, optionally in groups of 4, Luhn-valid
  for (const m of text.matchAll(/(?<![\d])(?:\d{4}[ -]?){3}\d{1,7}(?![\d])/g)) {
    const digits = m[0].replace(/[ -]/g, "");
    if (digits.length >= 13 && digits.length <= 19 && luhnValid(digits)) return true;
  }
  // IBAN (mod-97 valid)
  for (const m of text.toUpperCase().matchAll(/(?<![A-Z0-9])[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}/g)) {
    const compact = m[0].replace(/ /g, "");
    for (let len = 15; len <= Math.min(34, compact.length); len++) if (ibanValid(compact.slice(0, len))) return true;
  }
  // Polish PESEL (11 contiguous digits, valid checksum + month)
  for (const m of text.matchAll(/(?<!\d)\d{11}(?!\d)/g)) {
    if (peselValid(m[0])) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ check */

function variants(text: string): string[] {
  const f = fold(text);
  const l = leet(f);
  return [...new Set([f, l, despace(f), despace(l)])];
}


export function categorize(texts: string[]): Set<BlocklistCategory> {
  const hits = new Set<BlocklistCategory>();
  for (const text of texts) {
    if (!text) continue;
    for (const v of variants(text)) {
      if (THREATS.some((re) => re.test(v))) hits.add("threat");
      if (SLURS.some((re) => re.test(v))) hits.add("slur");
      if (SEXUAL.some((re) => re.test(v))) hits.add("sexual");
    }
    if (hasDoxxing(text)) hits.add("doxxing");
  }
  return hits;
}

/** Blocklist verdict: threats/slurs → reject; sexual/doxxing → review; otherwise allow. */
export function checkBlocklist(texts: string[]): ModerationVerdict {
  const hits = categorize(texts);
  if (hits.size === 0) return { decision: "allow" };
  const reasons = [...hits].sort();
  if (reasons.some((r) => REJECT_CATEGORIES.has(r))) return { decision: "reject", reasons };
  return { decision: "review", reasons };
}
