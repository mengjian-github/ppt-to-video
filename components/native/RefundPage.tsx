import { Container, inline } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import {
  PageHero,
  SectionList,
  FaqList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function RefundPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  return (
    <SiteChrome config={config} currentPath="/refund/">
      <PageHero title={c.h1} updated={c.lastUpdated}>
        {c.heroText ? <p className="pg-lead">{inline(c.heroText)}</p> : null}
      </PageHero>
      <Container>
        <div className="legal-panel">
          <SectionList sections={c.sections} />
        </div>
      </Container>
      <FaqList items={c.faq ?? []} title="Refund questions" />
      <Container>
        <div className="ss-cta-row refund-cta">
          <a className="ss-btn ss-btn-primary" href="/contact/">
            Ask about a refund
          </a>
        </div>
      </Container>
    </SiteChrome>
  );
}

export default RefundPage;
