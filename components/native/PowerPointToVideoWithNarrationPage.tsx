"use client";

import { useState } from "react";
import { Container } from "@/components/Layout";
import { SiteChrome } from "@/components/site/SiteChrome";
import type { NativeRouteProps } from "./registry";
import {
  PageHero,
  SectionList,
  FaqList,
  CtaRow,
  Paragraphs,
  ItemList,
  type ContentSection,
  type FaqItem,
  type Cta,
} from "./PageParts";
import PptToVideo from "./PptToVideo";
import { uiStringsFor } from "@/lib/ui-strings";

type NarrationPageContent = {
  h1: string;
  heroText?: string;
  lastUpdated?: string;
  ctas?: Cta[];
  sections: ContentSection[];
  faq?: FaqItem[];
};

function formatSeconds(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatClock(totalSeconds: number): string {
  const wholeSeconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function PresetExample({ section }: { section?: ContentSection }) {
  const [slides, setSlides] = useState(6);
  const [seconds, setSeconds] = useState(3);
  const total = slides * seconds;

  const focusControl = (id: string) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    if (element instanceof HTMLElement) element.focus();
  };

  return (
    <aside
      id="narration-preset"
      data-preset-example=""
      style={{
        flex: "1 1 300px",
        minWidth: 0,
        background: "#ffffff",
        color: "#08292b",
        border: "2px solid #0A5052",
        borderRadius: "14px",
        padding: "20px",
      }}
    >
      <p
        style={{
          margin: "0 0 6px",
          fontSize: "0.78rem",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "#0A5052",
          fontWeight: 700,
        }}
      >
        Editable preset example
      </p>
      <h2 style={{ margin: "0 0 14px", fontSize: "1.5rem" }}>
        {section?.title ?? "Narration preset"}
      </h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "12px",
          marginBottom: "12px",
        }}
      >
        <label style={{ display: "grid", gap: "4px", fontSize: "0.9rem", fontWeight: 700 }}>
          Slides
          <input
            type="number"
            min={1}
            max={400}
            step={1}
            value={slides}
            data-preset-slides=""
            onChange={(event) => {
              const next = Number.parseInt(event.target.value, 10);
              setSlides(Number.isFinite(next) ? Math.min(400, Math.max(1, next)) : 1);
            }}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "8px 10px",
              border: "1px solid #B9D2CE",
              borderRadius: "8px",
              fontSize: "1rem",
              color: "#08292b",
              background: "#ffffff",
            }}
          />
        </label>
        <label style={{ display: "grid", gap: "4px", fontSize: "0.9rem", fontWeight: 700 }}>
          Seconds per slide
          <input
            type="number"
            min={0.5}
            max={60}
            step={0.5}
            value={seconds}
            data-preset-seconds=""
            onChange={(event) => {
              const next = Number.parseFloat(event.target.value);
              setSeconds(Number.isFinite(next) ? Math.min(60, Math.max(0.5, Math.round(next * 2) / 2)) : 3);
            }}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "8px 10px",
              border: "1px solid #B9D2CE",
              borderRadius: "8px",
              fontSize: "1rem",
              color: "#08292b",
              background: "#ffffff",
            }}
          />
        </label>
      </div>

      <p
        data-preset-total=""
        style={{
          margin: "0 0 12px",
          padding: "10px 12px",
          background: "#DCEAE7",
          borderRadius: "10px",
          fontWeight: 700,
          lineHeight: 1.5,
        }}
      >
        {slides} slides × {formatSeconds(seconds)} seconds = {formatSeconds(total)} seconds = {formatClock(total)}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
        <button
          type="button"
          className="ss-btn"
          onClick={() => {
            setSlides(6);
            setSeconds(3);
          }}
        >
          6 × 3 s preset
        </button>
        <button
          type="button"
          className="ss-btn"
          onClick={() => {
            setSlides(6);
            setSeconds(6);
          }}
        >
          6 × 6 s preset
        </button>
        <button type="button" className="ss-btn" onClick={() => focusControl("slide-seconds")}>
          Use in converter
        </button>
      </div>

      <p style={{ margin: "0 0 12px", fontSize: "0.95rem", lineHeight: 1.55 }}>
        These figures are a starting point. Apply them with the converter's slide timing field, then attach your own
        recorded MP3, M4A or WAV narration file for the AAC audio track.
      </p>

      {section?.body ? <Paragraphs text={section.body} /> : null}
      {section?.items?.length ? <ItemList items={section.items} /> : null}
    </aside>
  );
}

export function PowerPointToVideoWithNarrationPage({ content, config }: NativeRouteProps) {
  const c = content as unknown as NarrationPageContent;
  const sections = c.sections ?? [];
  const presetSection = sections.find((section) => section.id === "narration-preset");
  const language = config.language || "en";
  const strings = uiStringsFor(language);

  return (
    <SiteChrome config={config} currentPath="/powerpoint-to-video-with-narration/">
      <PageHero title={c.h1} lead={c.heroText} updated={c.lastUpdated}>
        <CtaRow ctas={c.ctas} />
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "24px",
            alignItems: "flex-start",
            marginTop: "24px",
          }}
        >
          <div
            style={{
              flex: "1 1 520px",
              minWidth: 0,
              border: "2px solid #0A5052",
              borderRadius: "14px",
              overflow: "hidden",
            }}
          >
            <PptToVideo strings={strings} language={language} />
          </div>
          <PresetExample section={presetSection} />
        </div>
      </PageHero>
      <Container>
        <SectionList sections={sections} exclude={["narration-preset"]} />
      </Container>
      <FaqList items={c.faq ?? []} />
    </SiteChrome>
  );
}

export default PowerPointToVideoWithNarrationPage;
