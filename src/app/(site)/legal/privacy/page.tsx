import { LegalPage } from "@/components/LegalPage";
import { legalDocs } from "@/content/legal";
import { pageMetadata } from "@/lib/site";

const doc = legalDocs.privacy;

export const metadata = pageMetadata({ title: doc.title, description: doc.description, path: "/legal/privacy" });

export default function PrivacyPage() {
  return <LegalPage doc={doc} />;
}
