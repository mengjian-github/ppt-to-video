import { Container } from "@/components/Layout";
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

export function PptToMp4Page({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  const sections = c.sections ?? [];
  const closing = sections.filter((s) => s.id === "start-again");
  return (
    <SiteChrome config={config} currentPath="/ppt-to-mp4/">
      <PageHero title={c.h1} lead={c.heroText} updated={c.lastUpdated}>
        <CtaRow ctas={c.ctas} />
      </PageHero>
      <Container>
        <SectionList sections={sections} exclude={["start-again"]} />
      </Container>
      <FaqList items={c.faq ?? []} />
      <Container>
        <SectionList sections={closing} />
      </Container>
    </SiteChrome>
  );
}

export default PptToMp4Page;
