import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { agentsGuide, agentsIntro } from "@/content/agents";
import { pageMetadata } from "@/lib/site";
import styles from "../content.module.css";

export const metadata = pageMetadata({
  title: "Send Christmas postcards with AI agents: MCP, REST API, WebMCP",
  description:
    "Let your AI agent send real printed Christmas postcards. Connect our MCP server, call the REST API with OpenAPI 3.1, or use the website. Explicit test and live modes, no sign-up.",
  path: "/agents",
});

export default function AgentsPage() {
  return (
    <>
      <PageHeader title="Send postcards from your AI agent" lead={agentsIntro} />
      <Container width="narrow" className={styles.body}>
        <Prose markdown={agentsGuide} />
      </Container>
    </>
  );
}
