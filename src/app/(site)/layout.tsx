import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WebMcpTools } from "@/components/webmcp/WebMcpTools";
import { mppEnabled } from "@/server/payments/mpp";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <WebMcpTools mppEnabled={mppEnabled()} />
      <main id="main">{children}</main>
      <SiteFooter />
    </>
  );
}
