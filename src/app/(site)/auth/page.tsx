import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { pageMetadata } from "@/lib/site";
import { MARKDOWN_PAGES } from "@/server/seo/content";

const page = MARKDOWN_PAGES["/auth"];
export const metadata = pageMetadata({ ...page, path: "/auth" });
export default function AuthDocs() {
  return <>
    <PageHeader title={page.title} lead={page.description}><a href={page.twin}>Read the Markdown guide</a></PageHeader>
    <Container width="narrow"><Prose markdown={page.body()} /></Container>
  </>;
}
