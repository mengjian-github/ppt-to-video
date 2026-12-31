import { Container, Section, inline } from "@/components/Layout";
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

export function SupportPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  return (
    <SiteChrome config={config} currentPath="/support/">
      <PageHero title={c.h1} updated={c.lastUpdated}>
        {c.heroText ? <p className="pg-lead">{inline(c.heroText)}</p> : null}
        <div className="ss-cta-row support-cta">
          <a className="ss-btn ss-btn-primary" href="/contact/">
            Contact support
          </a>
          <a className="ss-btn" href="/#tool">
            Open the converter
          </a>
        </div>
      </PageHero>
      <Container>
        <SectionList sections={c.sections} />
      </Container>
      <FaqList items={c.faq ?? []} title="Support questions" />
      <Section id="still-stuck" title="Still stuck?">
        <Container>
          <p className="pg-body">
            Send us the deck details and what happened. We answer from the contact page.
          </p>
          <div className="ss-cta-row">
            <a className="ss-btn ss-btn-primary" href="/contact/">
              Contact support
            </a>
          </div>
        </Container>
      </Section>
    </SiteChrome>
  );
}

export default SupportPage;
