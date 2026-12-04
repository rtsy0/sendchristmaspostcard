import { notFound } from "next/navigation";
import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { pageMetadata } from "@/lib/site";
import { MARKDOWN_PAGES } from "@/server/seo/content";

export function generateStaticParams() { return [{ kind: "api" }, { kind: "mcp" }]; }

function docs(kind: string) {
  if (kind === "api") return { path: "/docs/api", ...MARKDOWN_PAGES["/docs/api"] };
  if (kind === "mcp") return { path: "/docs/mcp", ...MARKDOWN_PAGES["/docs/mcp"] };
  return null;
}

export async function generateMetadata({ params }: PageProps<"/docs/[kind]">) {
  const page = docs((await params).kind);
  return page ? pageMetadata(page) : {};
}

export default async function AgentDocs({ params }: PageProps<"/docs/[kind]">) {
  const page = docs((await params).kind);
  if (!page) notFound();
  return <>
    <PageHeader title={page.title} lead={page.description}><a href={page.twin}>Read the Markdown guide</a></PageHeader>
    <Container width="narrow"><Prose markdown={page.body()} /></Container>
  </>;
}
