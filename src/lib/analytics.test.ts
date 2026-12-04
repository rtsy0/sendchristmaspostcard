import { describe, expect, it } from "vitest";
import { redactAnalyticsEvent } from "./analytics";

const base = "https://sendchristmaspostcard.com";
const view = (path: string) => ({ type: "pageview" as const, url: `${base}${path}` });

describe("redactAnalyticsEvent", () => {
  it("passes ordinary pages through unchanged", () => {
    expect(redactAnalyticsEvent(view("/pricing"))).toEqual(view("/pricing"));
    expect(redactAnalyticsEvent(view("/"))).toEqual(view("/"));
  });

  it("replaces the order reference in /o/ paths", () => {
    const event = redactAnalyticsEvent(view("/o/scp_live_0123456789abcdef0123456789abcdef?paid=1"));
    expect(event).toEqual(view("/o/[ref]"));
    expect(JSON.stringify(event)).not.toContain("scp_live");
  });

  it("strips the Stripe session id from the checkout return page", () => {
    const event = redactAnalyticsEvent(view("/checkout/return?session_id=cs_live_secret123"));
    expect(event).toEqual(view("/checkout/return"));
  });

  it("redacts any deeper or unknown checkout path", () => {
    expect(redactAnalyticsEvent(view("/checkout/cs_live_abc/extra"))).toEqual(view("/checkout/[path]"));
  });

  it("drops every query parameter except utm_ campaign tags", () => {
    expect(redactAnalyticsEvent(view("/create?design=holly&utm_source=newsletter&email=a%40b.c&utm_campaign=xmas#top")))
      .toEqual(view("/create?utm_source=newsletter&utm_campaign=xmas"));
  });

  it("keeps a short ?ref= referral tag, but not free text in it", () => {
    expect(redactAnalyticsEvent(view("/?ref=producthunt&session_id=cs_live_x"))).toEqual(view("/?ref=producthunt"));
    expect(redactAnalyticsEvent(view("/?ref=mcp-servers.org_2"))).toEqual(view("/?ref=mcp-servers.org_2"));
    expect(redactAnalyticsEvent(view("/?ref=jane%40example.com"))).toEqual(view("/"));
    expect(redactAnalyticsEvent(view("/?ref=Jane%20Doe"))).toEqual(view("/"));
    expect(redactAnalyticsEvent(view(`/?ref=${"a".repeat(41)}`))).toEqual(view("/"));
  });

  it("drops admin pages entirely", () => {
    expect(redactAnalyticsEvent(view("/admin?status=held_for_review"))).toBeNull();
    expect(redactAnalyticsEvent(view("/admin/orders"))).toBeNull();
  });

  it("drops events whose URL cannot be parsed", () => {
    expect(redactAnalyticsEvent({ type: "pageview", url: "not a url" })).toBeNull();
  });

  it("redacts custom events the same way", () => {
    expect(redactAnalyticsEvent({ type: "event", url: `${base}/o/scp_test_${"a".repeat(32)}` }))
      .toEqual({ type: "event", url: `${base}/o/[ref]` });
  });
});
