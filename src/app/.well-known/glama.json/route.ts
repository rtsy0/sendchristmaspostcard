/** Glama connector ownership proof (public claim token, not a secret). */
export function GET() {
  return Response.json({
    $schema: "https://glama.ai/mcp/schemas/connector.json",
    claim: "glama_claim_RWmnZqPMgGS7BKvo8qzfV72yITGEjzHa",
  });
}
