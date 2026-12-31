import { Closing, Container, inline } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import PptToVideo from "./PptToVideo";
import {
  FaqList,
  SectionList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";

export function HomePage({ content, config }: NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText?: string;
    ctas?: Cta[];
    sections: ContentSection[];
    faq?: FaqItem[];
  };
  const strings = uiStringsFor(config.language || "en");

  return (
    <SiteChrome config={config} currentPath="/">
      <section className="home-hero" id="tool">
        <Container>
          <h1 className="home-h1">{c.h1}</h1>
          <PptToVideo strings={strings} language={config.language || "en"} />
          {c.heroText ? <p className="pg-lead home-lead">{inline(c.heroText)}</p> : null}
        </Container>
      </section>
      <SectionList sections={c.sections} />
      <FaqList items={c.faq ?? []} />
      <Closing
        id="closing"
        title="Turn your deck into a video"
        line="Drop your PowerPoint file above and save a real MP4 without uploading it."
        action={<a className="ss-btn ss-btn-primary" href="#pv-tool-root">Choose a deck</a>}
      />
    </SiteChrome>
  );
}

export default HomePage;
