import { Container, Section, inline } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import {
  PageHero,
  Paragraphs,
  SectionList,
  FaqList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function PrivacyPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  const toc = c.sections.filter((s) => s.title);
  return (
    <SiteChrome config={config} currentPath="/privacy/">
      <PageHero title={c.h1} updated={c.lastUpdated}>
        {c.heroText ? <p className="pg-lead">{inline(c.heroText)}</p> : null}
      </PageHero>
      <div className="legal-layout">
        <Container>
          <div className="legal-grid">
            <aside className="toc" aria-label="On this page">
              <p className="toc-title">On this page</p>
              <ol>
                {toc.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.title}</a>
                  </li>
                ))}
              </ol>
            </aside>
            <div className="legal-body">
              {c.sections.map((s) => (
                <section key={s.id} id={s.id} className="legal-section">
                  {s.title ? <h2>{s.title}</h2> : null}
                  {s.body ? <Paragraphs text={s.body} /> : null}
                </section>
              ))}
              {c.faq && c.faq.length ? (
                <Section id="faq" title="Questions and answers">
                  <FaqList items={c.faq} title="" />
                </Section>
              ) : null}
            </div>
          </div>
        </Container>
      </div>
      <SectionList sections={[]} />
    </SiteChrome>
  );
}

export default PrivacyPage;
