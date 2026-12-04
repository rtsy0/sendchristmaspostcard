import type { LegalDoc } from "@/content/legal";
import { longDate } from "@/lib/display";
import { Container } from "./Container";
import { PageHeader } from "./PageHeader";
import { Prose } from "./Prose";

/** Shared layout for /legal/* pages. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <PageHeader title={doc.title} lead={`Last updated ${longDate(doc.updated).replace(/^\w+ /, "")} 2026.`} />
      <Container width="narrow">
        <div style={{ paddingBlock: "3rem 6rem" }}>
          <Prose markdown={doc.body} />
        </div>
      </Container>
    </>
  );
}
