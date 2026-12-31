import { Container, Section } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import {
  PageHero,
  SectionList,
  FaqList,
  CtaRow,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function PowerPointExportGuidePage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  return (
    <SiteChrome config={config} currentPath="/powerpoint-export-guide/">
      <PageHero title={c.h1} lead={c.heroText} updated={c.lastUpdated}>
        <CtaRow ctas={c.ctas} />
      </PageHero>
      <Container>
        <SectionList sections={c.sections} />
      </Container>
      <FaqList items={c.faq ?? []} title="Export questions" />
      <Section id="related" title="Related pages">
        <p className="pg-body">
          Questions about a plan, a charge or a refund are answered on the{" "}
          <a href="/support/">support page</a> and in the{" "}
          <a href="/refund/">refund and cancellation policy</a>.
        </p>
      </Section>
    </SiteChrome>
  );
}

export default PowerPointExportGuidePage;
