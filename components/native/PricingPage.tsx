import { Container, inline } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import { PricingPlans } from "./PricingPlans";
import {
  PageHero,
  SectionList,
  FaqList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function PricingPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  return (
    <SiteChrome config={config} currentPath="/pricing/">
      <PageHero title={c.h1}>
        {c.heroText ? <p className="pg-lead">{inline(c.heroText)}</p> : null}
      </PageHero>
      <section className="pricing-band" id="plans">
        <Container>
          <PricingPlans />
        </Container>
      </section>
      <Container>
        <SectionList sections={c.sections} exclude={["plans"]} />
      </Container>
      <FaqList items={c.faq ?? []} title="Pricing questions" />
    </SiteChrome>
  );
}

export default PricingPage;
