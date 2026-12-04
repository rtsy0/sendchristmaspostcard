import { describe, expect, it } from "vitest";
import { buildItemRequest } from "@/server/fulfillment/printone";
import { assertDraftRequest, draftCleanupGuidance, draftListQueries, summarizeListedDraft } from "../../scripts/printone-proof-helpers";

const address = { name: "Proof recipient", line1: "1 Example Road", postalCode: "1000 AA", city: "Example", country: "NL" };
const frontUrl = "https://sendchristmaspostcard.com/print-examples/a6-front.png";
const backUrl = "https://sendchristmaspostcard.com/print-examples/a6-back.png";

describe("print.one proof helpers", () => {
  it("only lets a draft item request through", () => {
    expect(() => assertDraftRequest(buildItemRequest({ address, frontUrl, backUrl, draft: true }))).not.toThrow();
    expect(() => assertDraftRequest(buildItemRequest({ address, frontUrl, backUrl }))).toThrow(/draft/);
    expect(() => assertDraftRequest({ ...buildItemRequest({ address, frontUrl, backUrl, draft: true }), sendDate: "2026-12-05" })).toThrow(/sendDate/);
  });

  it("lists campaign items with the draft filter, in the documented and the plain form", () => {
    const since = new Date("2026-12-04T10:00:00.000Z");
    const queries = draftListQueries(since);
    expect(queries.map((query) => query["filter.draft"])).toEqual(["$eq:true", "true"]);
    for (const query of queries) {
      expect(query).toMatchObject({ "filter.createdAt": "$gte:2026-12-04T10:00:00.000Z", limit: "200" });
    }
  });

  it("finds the draft by id in a listing and checks the merge variables round-trip", () => {
    const page = { data: [
      { id: "itm_other", status: "draft", draft: true },
      { id: "itm_proof", status: "draft", friendlyStatus: "Draft", draft: true, mergeVariables: { front: frontUrl, back: backUrl }, warnings: [] },
    ] };
    expect(summarizeListedDraft(page, { itemId: "itm_proof", frontUrl, backUrl })).toEqual({
      found: true, listed: 2, draft: true, status: "draft", friendlyStatus: "Draft",
      frontUnchanged: true, backUnchanged: true, errors: undefined, warnings: [],
    });
    expect(summarizeListedDraft({ data: [{ ...page.data[1], mergeVariables: { front: frontUrl, back: "https://example.com/x.png" } }] },
      { itemId: "itm_proof", frontUrl, backUrl })).toMatchObject({ found: true, backUnchanged: false });
    expect(summarizeListedDraft(page, { itemId: "itm_missing", frontUrl, backUrl })).toEqual({ found: false, listed: 2 });
    expect(summarizeListedDraft(null, { itemId: "itm_proof", frontUrl, backUrl })).toEqual({ found: false, listed: 0 });
  });

  it("tells the operator to delete the draft in the portal, since the API cannot address it", () => {
    const text = draftCleanupGuidance("cmp_fixture", "itm_proof").join("\n");
    expect(text).toContain("itm_proof");
    expect(text).toContain("cmp_fixture");
    expect(text).toMatch(/portal/i);
    expect(text).toMatch(/404/);
  });
});
