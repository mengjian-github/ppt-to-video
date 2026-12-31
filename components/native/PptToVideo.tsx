"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

// The Ppt to Video tool: pick a deck (or try the sample), set slide time,
// optionally attach narration, export a real MP4 in this browser.
// The DOM hooks here are the tool's contract: [data-tool-output], [data-sample],
// [data-filmstrip][data-ready], [data-slide], [data-download], [data-input].

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatClock, renderThumbnail, type SlideSpec } from "./pptx/draw";
import { sampleDeck } from "./pptx/sample";
import { parsePptx } from "./pptx/pptx";
import { isPdfFile, parsePdf } from "./pptx/pdf";
import { decodeNarration, encodeMp4, ExportError, type ExportResult } from "./pptx/encode";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type Deck = { name: string; slides: SlideSpec[]; thumbs: string[]; sample: boolean };
type Narration = { name: string; buffer: AudioBuffer | null };
type Phase = "empty" | "ready" | "working" | "done" | "error";
type ResultInfo = ExportResult & { url: string; fileName: string };

export type PptToVideoProps = {
  strings: UiStrings;
  language: string;
};

const MAX_SLIDES = 400;

export default function PptToVideo({ strings: t }: PptToVideoProps) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [narration, setNarration] = useState<Narration | null>(null);
  const [secondsInput, setSecondsInput] = useState("3");
  const [phase, setPhase] = useState<Phase>("empty");
  const [errorText, setErrorText] = useState("");
  const [result, setResult] = useState<ResultInfo | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<{ value: number; label: string } | null>(null);
  const [overDeck, setOverDeck] = useState(false);
  const [overNarration, setOverNarration] = useState(false);
  const deckInputRef = useRef<HTMLInputElement | null>(null);
  const narrationInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef({ cancelled: false });
  const resultUrlRef = useRef<string | null>(null);

  const seconds = useMemo(() => {
    const parsed = Number.parseFloat(secondsInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return 3;
    return Math.min(60, Math.max(0.5, Math.round(parsed * 20) / 20));
  }, [secondsInput]);

  const slideCount = deck?.slides.length ?? 0;
  const totalDuration = slideCount * seconds;

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
  }, []);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const fail = useCallback((message: string, code: string) => {
    setErrorText(message);
    setPhase("error");
    setProgress(null);
    setReading(false);
    const root = document.getElementById("pv-tool-root");
    if (root) root.dataset.error = code;
  }, []);

  const buildThumbs = useCallback(async (slides: SlideSpec[]): Promise<string[]> => {
    const thumbs: string[] = [];
    for (const slide of slides.slice(0, 80)) {
      try {
        thumbs.push(await renderThumbnail(slide, 256));
      } catch {
        thumbs.push("");
      }
    }
    while (thumbs.length < slides.length) thumbs.push("");
    return thumbs;
  }, []);

  const loadDeckFile = useCallback(
    async (file: File) => {
      setErrorText("");
      if (/\.ppt$/i.test(file.name) || file.type === "application/vnd.ms-powerpoint") {
        fail(t.errLegacyPpt, "legacy_ppt");
        return;
      }
      const lower = file.name.toLowerCase();
      const isPptx = lower.endsWith(".pptx") || file.type.includes("presentationml");
      const isPdf = isPdfFile(file);
      if (!isPptx && !isPdf) {
        fail(t.errUnsupportedFile, "unsupported_format");
        return;
      }
      setReading(true);
      setPhase(deck ? "ready" : "empty");
      clearResult();
      try {
        const buffer = await file.arrayBuffer();
        let slides: SlideSpec[];
        try {
          slides = isPdf ? await parsePdf(buffer) : await parsePptx(buffer);
        } catch {
          fail(t.errUnreadableDeck, "unreadable");
          return;
        }
        if (!slides || slides.length === 0) {
          fail(t.errEmptyDeck, "empty");
          return;
        }
        const trimmed = slides.slice(0, MAX_SLIDES);
        const thumbs = await buildThumbs(trimmed);
        setDeck({ name: file.name, slides: trimmed, thumbs, sample: false });
        setPhase("ready");
        setErrorText("");
      } catch {
        fail(t.errUnreadableDeck, "unreadable");
      } finally {
        setReading(false);
      }
    },
    [buildThumbs, clearResult, deck, fail, t],
  );

  const loadSample = useCallback(async () => {
    setReading(true);
    clearResult();
    setErrorText("");
    try {
      const slides = sampleDeck();
      const thumbs = await buildThumbs(slides);
      setDeck({ name: "sample-deck", slides, thumbs, sample: true });
      setPhase("ready");
    } catch {
      fail(t.errSampleFailed, "sample_failed");
    } finally {
      setReading(false);
    }
  }, [buildThumbs, clearResult, fail, t]);

  const loadNarrationFile = useCallback(
    async (file: File) => {
      try {
        const buffer = await file.arrayBuffer();
        const decoded = await decodeNarration(buffer);
        setNarration({ name: file.name, buffer: decoded });
        clearResult();
        if (deck) setPhase("ready");
      } catch {
        setNarration({ name: file.name, buffer: null });
      }
    },
    [clearResult, deck],
  );

  const onSecondsChange = (value: string) => {
    setSecondsInput(value);
    if (result) {
      clearResult();
      if (deck) setPhase("ready");
    }
  };

  const moveSlide = (index: number, delta: number) => {
    if (!deck) return;
    const target = index + delta;
    if (target < 0 || target >= deck.slides.length) return;
    const slides = deck.slides.slice();
    const thumbs = deck.thumbs.slice();
    [slides[index], slides[target]] = [slides[target], slides[index]];
    [thumbs[index], thumbs[target]] = [thumbs[target], thumbs[index]];
    setDeck({ ...deck, slides, thumbs });
    clearResult();
    if (phase === "done") setPhase("ready");
  };

  const removeSlide = (index: number) => {
    if (!deck) return;
    const slides = deck.slides.filter((_, i) => i !== index);
    const thumbs = deck.thumbs.filter((_, i) => i !== index);
    clearResult();
    if (slides.length === 0) {
      setDeck(null);
      setPhase("empty");
      return;
    }
    setDeck({ ...deck, slides, thumbs });
    if (phase === "done") setPhase("ready");
  };

  const startExport = useCallback(async () => {
    if (!deck || reading || phase === "working") return;
    cancelRef.current = { cancelled: false };
    clearResult();
    setErrorText("");
    setPhase("working");
    setProgress({ value: 1, label: t.stagePrepare });
    try {
      const res = await encodeMp4({
        slides: deck.slides,
        slideSeconds: seconds,
        narration: narration?.buffer ?? null,
        signal: cancelRef.current,
        onProgress: (p) => {
          let label = t.stagePrepare;
          if (p.stage === "video") {
            label = formatMessage(t.stageVideo, {});
            if (p.slide && p.slides) label = `${t.stageVideo} · ${p.slide}/${p.slides}`;
          } else if (p.stage === "audio") label = t.stageAudio;
          else if (p.stage === "finish") label = t.stageFinish;
          setProgress({ value: p.value, label });
        },
      });
      const url = URL.createObjectURL(res.blob);
      resultUrlRef.current = url;
      const base = deck.name.replace(/\.[^.]+$/, "") || "deck";
      setResult({ ...res, url, fileName: `${base}.mp4` });
      setPhase("done");
      setProgress(null);
    } catch (err) {
      setProgress(null);
      if (err instanceof ExportError) {
        if (err.code === "cancelled") {
          setPhase(deck ? "ready" : "empty");
          setErrorText(t.errCancelled);
        } else if (err.code === "unsupported") {
          fail(t.errNoEncoder, "no_encoder");
        } else {
          fail(t.errEncodeFailed, "encode_failed");
        }
      } else {
        fail(t.errEncodeFailed, "encode_failed");
      }
    }
  }, [clearResult, deck, fail, narration, phase, reading, seconds, t]);

  const cancelExport = () => {
    cancelRef.current.cancelled = true;
  };

  const onPrimary = () => {
    if (!deck || reading) {
      deckInputRef.current?.focus();
      deckInputRef.current?.click();
      return;
    }
    void startExport();
  };

  const statusText = (() => {
    if (reading) return t.outputReading;
    if (phase === "working") {
      return formatMessage(t.outputWorking, {
        slides: slideCount,
        duration: formatClock(totalDuration),
        stage: progress?.label ?? t.stagePrepare,
      });
    }
    if (phase === "done" && result) {
      return formatMessage(result.hasAudio ? t.outputDone : t.outputDoneNoAudio, {
        slides: slideCount,
        duration: formatClock(totalDuration),
        width: result.width,
        height: result.height,
        frames: result.frames,
      });
    }
    if (phase === "error" && errorText) return errorText;
    if (deck) {
      return formatMessage(t.outputDeck, {
        slides: slideCount,
        duration: formatClock(totalDuration),
      });
    }
    return t.outputEmpty;
  })();

  const toolState =
    phase === "working" || reading
      ? "working"
      : phase === "done"
        ? "success"
        : phase === "error"
          ? "error"
          : "idle";

  const isReady = !!deck && !reading && phase !== "working";
  const primaryLabel =
    phase === "working"
      ? t.primaryWorking
      : isReady
        ? t.primaryReady
        : t.primaryNotReady;
  const maxSeconds = Math.max(seconds, 1);

  return (
    <div
      id="pv-tool-root"
      className="ss-tool pv-tool"
      data-capability="pptx-to-mp4-local"
      data-operation="pptx-to-mp4-local"
      data-state={toolState}
      data-error={phase === "error" ? "tool_error" : undefined}
    >
      <div className="pv-inputs">
        <div
          className={`ss-drop pv-drop${overDeck ? " is-over" : ""}`}
          data-over={overDeck ? "" : undefined}
          data-primary-upload=""
          onDragOver={(e) => {
            e.preventDefault();
            setOverDeck(true);
          }}
          onDragLeave={() => setOverDeck(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOverDeck(false);
            const file = e.dataTransfer?.files?.[0];
            if (file) void loadDeckFile(file);
          }}
        >
          <span className="pv-drop-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4" />
              <path d="M7 9l5-5 5 5" />
              <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
            </svg>
          </span>
          <div className="pv-drop-copy">
            <p className="pv-drop-title">{deck ? deck.name : t.deckDrop}</p>
            <p className="pv-drop-hint">{t.deckHint}</p>
          </div>
          <label className="ss-btn pv-choose" htmlFor="pv-deck-input">
            {t.deckChoose}
          </label>
          <input
            id="pv-deck-input"
            ref={deckInputRef}
            className="pv-file"
            type="file"
            name="deck"
            data-input="deck"
            data-tool-input="deck"
            accept=".pptx,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/pdf"
            aria-label={t.deckInputLabel}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void loadDeckFile(file);
              e.target.value = "";
            }}
          />
        </div>

        {deck ? (
          <ol
            className="pv-filmstrip"
            data-filmstrip=""
            data-ready="true"
            aria-label={t.filmstripLabel}
          >
            {deck.slides.map((_, index) => (
              <li key={index} className="pv-frame" data-slide="">
                {deck.thumbs[index] ? (
                  <img
                    className="pv-thumb"
                    src={deck.thumbs[index]}
                    alt={formatMessage(t.slideLabel, { n: index + 1 })}
                    width={144}
                    height={81}
                    loading="lazy"
                  />
                ) : (
                  <span className="pv-thumb pv-thumb-empty" aria-hidden="true" />
                )}
                <div className="pv-frame-meta">
                  <span className="pv-frame-name">{formatMessage(t.slideLabel, { n: index + 1 })}</span>
                </div>
                <div className="pv-frame-bar" aria-hidden="true">
                  <span style={{ width: `${Math.max(10, Math.min(100, (seconds / maxSeconds) * 100))}%` }} />
                </div>
                <div className="pv-frame-actions">
                  <button
                    type="button"
                    className="pv-icon-btn"
                    aria-label={formatMessage(t.moveUp, { n: index + 1 })}
                    disabled={index === 0}
                    onClick={() => moveSlide(index, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="pv-icon-btn"
                    aria-label={formatMessage(t.moveDown, { n: index + 1 })}
                    disabled={index === deck.slides.length - 1}
                    onClick={() => moveSlide(index, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="pv-icon-btn pv-icon-remove"
                    aria-label={formatMessage(t.removeSlide, { n: index + 1 })}
                    onClick={() => removeSlide(index)}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="pv-controls">
          <div className="pv-field">
            <label htmlFor="slide-seconds">{t.secondsLabel}</label>
            <input
              id="slide-seconds"
              name="slide-seconds"
              data-tool-input="slide-seconds"
              type="number"
              inputMode="decimal"
              min={0.5}
              max={60}
              step={0.5}
              value={secondsInput}
              onChange={(e) => onSecondsChange(e.target.value)}
              aria-describedby="pv-seconds-hint"
            />
            <p className="pv-hint" id="pv-seconds-hint">
              {t.secondsHint}
            </p>
          </div>

          <div
            className={`ss-drop pv-drop pv-drop-small${overNarration ? " is-over" : ""}`}
            data-over={overNarration ? "" : undefined}
            onDragOver={(e) => {
              e.preventDefault();
              setOverNarration(true);
            }}
            onDragLeave={() => setOverNarration(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOverNarration(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) void loadNarrationFile(file);
            }}
          >
            <div className="pv-drop-copy">
              <p className="pv-drop-title">{t.narrationLabel}</p>
              <p className="pv-drop-hint pv-narration-name">{narration ? narration.name : t.narrationHint}</p>
            </div>
            <label className="ss-btn pv-choose pv-choose-small" htmlFor="pv-narration-input">
              {t.narrationChoose}
            </label>
            <input
              id="pv-narration-input"
              ref={narrationInputRef}
              className="pv-file"
              type="file"
              name="narration"
            data-input="narration"
            data-tool-input="narration"
              accept="audio/*"
              aria-label={t.narrationInputLabel}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void loadNarrationFile(file);
                e.target.value = "";
              }}
            />
            {narration ? (
              <button
                type="button"
                className="pv-text-btn"
                onClick={() => {
                  setNarration(null);
                  clearResult();
                }}
              >
                {t.removeNarration}
              </button>
            ) : null}
          </div>
        </div>

        <div className="pv-actions">
          <button
            type="button"
            className="ss-btn ss-btn-primary pv-primary"
            data-primary=""
            aria-disabled={isReady ? undefined : "true"}
            disabled={phase === "working"}
            aria-busy={phase === "working" ? true : undefined}
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
          <button
            type="button"
            className="pv-sample"
            data-sample=""
            data-shipsite-sample=""
            onClick={() => void loadSample()}
          >
            {t.sampleButton}
          </button>
        </div>

        <div className="pv-output">
          <p className="pv-status" data-tool-output="" role="status" aria-live="polite">
            {statusText}
          </p>

          {phase === "working" ? (
            <div className="pv-progress">
              <div
                className="pv-progress-track"
                role="progressbar"
                aria-label={t.progressLabel}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress?.value ?? 0}
              >
                <span style={{ width: `${progress?.value ?? 0}%` }} />
              </div>
              <p className="pv-progress-label">{progress?.label}</p>
              <button type="button" className="pv-text-btn pv-cancel" onClick={cancelExport}>
                {t.cancelExport}
              </button>
            </div>
          ) : null}

          {phase === "done" && result ? (
            <div className="pv-result">
              <a
                className="ss-btn ss-btn-primary pv-download"
                href={result.url}
                download={result.fileName}
                data-download=""
                data-state="ready"
              >
                {t.downloadLabel}
              </a>
              <p className="pv-result-note">{t.downloadNote}</p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
