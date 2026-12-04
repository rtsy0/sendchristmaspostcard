import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WebMcpTools } from "@/components/webmcp/WebMcpTools";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <WebMcpTools />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
