import { LegalPage } from "@/components/LegalPage";
import { legalDocs } from "@/content/legal";
import { pageMetadata } from "@/lib/site";

const doc = legalDocs.terms;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/legal/terms" });

export default function TermsPage() {
  return <LegalPage doc={doc} />;
}
