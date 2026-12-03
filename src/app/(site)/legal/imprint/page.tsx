import { LegalPage } from "@/components/LegalPage";
import { legalDocs } from "@/content/legal";
import { pageMetadata } from "@/lib/site";

const doc = legalDocs.imprint;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/legal/imprint" });

export default function ImprintPage() {
  return <LegalPage doc={doc} />;
}
