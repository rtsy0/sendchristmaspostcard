import { Container } from "@/components/Container";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { agentsGuide, agentsIntro } from "@/content/agents";
import { pageMetadata } from "@/lib/site";
import styles from "../content.module.css";

export const metadata = pageMetadata({
  title: "Send postcards with AI agents",
  description:
    "Connect your AI agent by MCP, REST API or WebMCP to preview and send printed Christmas postcards. Prepare an order without signing up; nothing is charged until the person pays.",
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
