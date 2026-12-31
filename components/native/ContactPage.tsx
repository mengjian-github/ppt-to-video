import { Container, Section, inline } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import { ContactForm } from "./ContactForm";
import {
  PageHero,
  SectionList,
  FaqList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function ContactPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    lastUpdated?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  const strings = uiStringsFor(config.language || "en");
  return (
    <SiteChrome config={config} currentPath="/contact/">
      <PageHero title={c.h1} updated={c.lastUpdated}>
        {c.heroText ? <p className="pg-lead">{inline(c.heroText)}</p> : null}
      </PageHero>
      <Container>
        <div className="contact-grid">
          <Section id="message" title="Send a message">
            <ContactForm strings={strings} />
          </Section>
          <aside className="contact-aside">
            <p className="contact-aside-title">What to include</p>
            <ul className="site-list">
              <li>
                <span>Which page or tool you used, and the deck name or size if it is about a conversion.</span>
              </li>
              <li>
                <span>What you expected and what happened, including any error message you saw.</span>
              </li>
              <li>
                <span>The email you paid with, if the question is about a plan or billing.</span>
              </li>
            </ul>
            <p className="pg-body">
              We answer support and refund questions from this form. For common questions,{" "}
              <a href="/support/">the support page</a> answers them faster.
            </p>
          </aside>
        </div>
      </Container>
      <SectionList sections={c.sections} exclude={["message"]} />
      <FaqList items={c.faq ?? []} title="Before you write" />
    </SiteChrome>
  );
}

export default ContactPage;
