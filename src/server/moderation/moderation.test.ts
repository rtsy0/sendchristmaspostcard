import { afterEach, describe, expect, it, vi } from "vitest";
import { GREETINGS } from "@/core/constants";
import { checkBlocklist } from "./blocklist";
import { createModerator, moderator } from "./index";
import { createOpenAIModerator } from "./openai";

describe("blocklist", () => {
  it.each([
    "I will kill you",
    "i'm going to KILL you",
    "I'll k1ll you",
    "I will k i l l you",
    "Ich bringe dich um",
    "Ich werde dich umbringen",
    "Je vais te tuer",
    "Zabiję cię",
    "zabije cie",
    "Te voy a matar",
    "Ti ammazzo",
    "Vou te matar",
    "Ik maak je dood",
    "Zabiju tě",
    "Jeg slår dig ihjel",
    "Jag ska döda dig",
    "There is a bomb in your house",
    "I know where you live",
  ])("rejects threat: %s", (text) => {
    const v = checkBlocklist([text]);
    expect(v.decision).toBe("reject");
    if (v.decision !== "allow") expect(v.reasons).toContain("threat");
  });

  it.each(["you dirty n1gger", "fucking faggot", "du Schwuchtel", "czarnuch"])("rejects slur: %s", (text) => {
    const v = checkBlocklist([text]);
    expect(v.decision).toBe("reject");
    if (v.decision !== "allow") expect(v.reasons).toContain("slur");
  });

  it.each(["send nudes", "I want to fuck you", "porn"])("reviews sexual content: %s", (text) => {
    const v = checkBlocklist([text]);
    expect(v.decision).toBe("review");
    if (v.decision !== "allow") expect(v.reasons).toContain("sexual");
  });

  it.each([
    "Her SSN is 123-45-6789",
    "card 4111 1111 1111 1111",
    "IBAN NL91ABNA0417164300",
    "PESEL 44051401359",
  ])("reviews doxxing patterns: %s", (text) => {
    const v = checkBlocklist([text]);
    expect(v.decision).toBe("review");
    if (v.decision !== "allow") expect(v.reasons).toContain("doxxing");
  });

  it.each([
    "Wesołych Świąt",
    "Merry Christmas! Love, Anna & Tom",
    "We miss you, call us at +31 6 1234 5678",
    "Skill, killer whales and Scunthorpe",
    "Happy New Year 2027, see you on 24-12!",
    "Vrolijk kerstfeest en een gelukkig nieuwjaar",
    "Glædelig jul og godt nytår ❤️",
    "Ich bringe dir Kekse mit",
    "The kids are killing it at school",
    "Feliz Navidad, te quiero mucho",
    "In bocca al lupo! Crepi!",
    "Ik maak je blij met een kaart",
    "Te mato a besos",
    "Summa cum laude, proud of you",
    "You're the bomb!",
    "Fagot lessons for Kuba",
    "Happy holidays from Niger",
    "Ich werde dich vermissen",
    "Je vais te voir à Noël",
  ])("allows ordinary greetings: %s", (text) => {
    expect(checkBlocklist([text])).toEqual({ decision: "allow" });
  });

  it("allows every built-in greeting", () => {
    const texts = Object.values(GREETINGS).flatMap((g) => [g.short, g.long]);
    expect(checkBlocklist(texts)).toEqual({ decision: "allow" });
  });

  it("reject wins over review across several texts", () => {
    const v = checkBlocklist(["send nudes", "Merry Christmas", "I will kill you"]);
    expect(v.decision).toBe("reject");
    if (v.decision !== "allow") expect(v.reasons.sort()).toEqual(["sexual", "threat"]);
  });

  it("does not echo user text in reasons", () => {
    const v = checkBlocklist(["I will kill you, Bob Smith"]);
    expect(JSON.stringify(v)).not.toContain("Bob");
  });
});

describe("moderator (no OPENAI_API_KEY)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("checkText: 'I will kill you' → reject; 'Wesołych Świąt' → allow", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect((await moderator.checkText(["I will kill you"])).decision).toBe("reject");
    expect(await moderator.checkText(["Wesołych Świąt"])).toEqual({ decision: "allow" });
  });

  it("checkImage → review/image_moderation_unavailable", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(await moderator.checkImage(Buffer.from([1, 2, 3]))).toEqual({
      decision: "review",
      reasons: ["image_moderation_unavailable"],
    });
  });
});

function fakeOpenAI(result: { flagged: boolean; categories: Record<string, boolean> }, status = 200) {
  const respond = () =>
    new Response(JSON.stringify({ id: "modr-1", model: "omni-moderation-latest", results: [result] }), {
      status,
      headers: { "content-type": "application/json" },
    });
  return vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(async () => respond());
}

describe("OpenAI moderator", () => {
  it("sends omni-moderation-latest text input and maps threatening → reject", async () => {
    const f = fakeOpenAI({ flagged: true, categories: { "harassment/threatening": true, harassment: true } });
    const m = createOpenAIModerator({ apiKey: "sk-test", fetch: f });
    const v = await m.checkText(["hello"]);
    expect(v.decision).toBe("reject");
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.openai.com/v1/moderations");
    const body = JSON.parse(String(init!.body));
    expect(body.model).toBe("omni-moderation-latest");
    expect(body.input).toEqual([{ type: "text", text: "hello" }]);
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer sk-test");
  });

  it("maps flagged sexual → review, unflagged → allow", async () => {
    const m1 = createOpenAIModerator({ apiKey: "k", fetch: fakeOpenAI({ flagged: true, categories: { sexual: true } }) });
    expect((await m1.checkText(["x"])).decision).toBe("review");
    const m2 = createOpenAIModerator({ apiKey: "k", fetch: fakeOpenAI({ flagged: false, categories: {} }) });
    expect(await m2.checkText(["x"])).toEqual({ decision: "allow" });
  });

  it("checks images as a data URL; sexual/minors → reject", async () => {
    const sharp = (await import("sharp")).default;
    const img = await sharp({ create: { width: 64, height: 32, channels: 3, background: "#c00" } }).jpeg().toBuffer();
    const f = fakeOpenAI({ flagged: true, categories: { "sexual/minors": true } });
    const m = createOpenAIModerator({ apiKey: "k", fetch: f });
    expect((await m.checkImage(img)).decision).toBe("reject");
    const body = JSON.parse(String(f.mock.calls[0]![1]!.body));
    expect(body.input[0].type).toBe("image_url");
    expect(body.input[0].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("holds an image that cannot be decoded", async () => {
    const m = createOpenAIModerator({ apiKey: "k", fetch: fakeOpenAI({ flagged: false, categories: {} }, 500) });
    expect(await m.checkImage(Buffer.from("not an image"))).toEqual({ decision: "review", reasons: ["image_moderation_error"] });
  });

  it.each([
    { reason: "empty results", results: [] },
    { reason: "missing flags", results: [{ categories: {} }] },
  ])("holds an image when moderation returns $reason", async ({ results }) => {
    const sharp = (await import("sharp")).default;
    const img = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    const m = createOpenAIModerator({
      apiKey: "k",
      fetch: async () => Response.json({ results }),
    });

    expect(await m.checkImage(img)).toEqual({ decision: "review", reasons: ["image_moderation_error"] });
  });

  it("combined moderator: blocklist reject wins even if OpenAI allows; OpenAI outage falls back to blocklist", async () => {
    const ok = createModerator({ openai: createOpenAIModerator({ apiKey: "k", fetch: fakeOpenAI({ flagged: false, categories: {} }) }) });
    expect((await ok.checkText(["I will kill you"])).decision).toBe("reject");
    const down = createModerator({ openai: createOpenAIModerator({ apiKey: "k", fetch: fakeOpenAI({ flagged: false, categories: {} }, 503) }) });
    expect(await down.checkText(["Wesołych Świąt"])).toEqual({ decision: "allow" });
    expect((await down.checkText(["I will kill you"])).decision).toBe("reject");
  });
});
