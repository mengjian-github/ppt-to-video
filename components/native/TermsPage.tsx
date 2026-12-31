import { Container } from "@/components/Layout";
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

export function TermsPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  return (
    <SiteChrome config={config} currentPath="/terms/">
      <PageHero title={c.h1}>
        {c.heroText ? <p className="pg-lead">{c.heroText}</p> : null}
      </PageHero>
      <Container>
        <div className="legal-panel">
          <SectionList sections={c.sections} />
          <FaqList items={c.faq ?? []} />
        </div>
      </Container>
    </SiteChrome>
  );
}

export default TermsPage;
