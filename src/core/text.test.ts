import { describe, expect, it } from "vitest";
import { sanitizeText } from "./text";

describe("sanitizeText", () => {
  it("removes bidi overrides and isolates with a warning", () => {
    const r = sanitizeText("abc‮def⁦ghi⁩‪‫‬‭⁧⁨");
    expect(r.text).toBe("abcdefghi");
    expect(r.warnings).toHaveLength(1);
  });

  it("normalizes NFD to NFC", () => {
    const nfd = "Wesołych Świąt".normalize("NFD");
    expect(nfd).not.toBe("Wesołych Świąt");
    expect(sanitizeText(nfd).text).toBe("Wesołych Świąt");
    expect(sanitizeText("Wesoły".normalize("NFD")).warnings).toEqual([]);
  });

  it("strips C0 controls", () => {
    const r = sanitizeText("\u0007hi");
    expect(r.text).toBe("hi");
    expect(r.warnings).toHaveLength(1);
  });

  it("strips DEL and C1 controls", () => {
    expect(sanitizeText("a\u007Fb\u0085c\u009Fd").text).toBe("abcd");
  });

  it("keeps newlines and normalizes CRLF / CR", () => {
    expect(sanitizeText("Dear Anna,\nHappy days\r\nLove\rTom").text).toBe("Dear Anna,\nHappy days\nLove\nTom");
  });

  it("turns tabs into spaces rather than gluing words", () => {
    expect(sanitizeText("a\tb").text).toBe("a b");
  });

  it("collapses 3+ blank lines to 2", () => {
    expect(sanitizeText("a\n\n\n\n\n\nb").text).toBe("a\n\n\nb");
    expect(sanitizeText("a\n \n\t\n  \n\nb").text).toBe("a\n\n\nb");
    expect(sanitizeText("a\n\n\nb").text).toBe("a\n\n\nb");
    expect(sanitizeText("a\n\nb").text).toBe("a\n\nb");
  });

  it("trims", () => {
    expect(sanitizeText("  \n hello \n\n ").text).toBe("hello");
  });

  it("keeps diacritics and emoji (renderer decides)", () => {
    const s = "Glædelig jul! Veselé Vánoce 🎄👨‍👩‍👧";
    expect(sanitizeText(s)).toEqual({ text: s, warnings: [] });
  });

  it("does not shorten a 600-char wall of text with no spaces", () => {
    const s = "x".repeat(600);
    expect(sanitizeText(s).text).toBe(s);
  });
});
