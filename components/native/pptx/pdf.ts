// PDF decks: a visitor who hands the tool a PDF report instead of a .pptx
// still gets a video of its pages. Pages are rendered on demand with pdf.js
// and cached, so a 32-page report never holds 32 full-size bitmaps at once.

import type { SlideSpec } from "./draw";

type PdfJs = typeof import("pdfjs-dist");
type PdfDoc = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;
type PdfPage = Awaited<ReturnType<PdfDoc["getPage"]>>;

let pdfjsPromise: Promise<PdfJs> | null = null;

async function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      const lib = (mod as unknown as { default?: PdfJs }).default ?? (mod as unknown as PdfJs);
      lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return lib;
    });
  }
  return pdfjsPromise;
}

export async function parsePdf(buf: ArrayBuffer, onPage?: (done: number, total: number) => void): Promise<SlideSpec[]> {
  const pdfjs = await loadPdfJs();
  const doc = (await pdfjs.getDocument({
    data: new Uint8Array(buf),

    useWorkerFetch: false,
  }).promise) as PdfDoc;
  const pages: PdfPage[] = [];
  const count = Math.min(doc.numPages, 400);
  for (let i = 1; i <= count; i += 1) {
    pages.push(await doc.getPage(i));
  }
  const cache = new Map<string, HTMLCanvasElement>();
  const renderPage = async (index: number, W: number, H: number): Promise<HTMLCanvasElement> => {
    const key = `${index}:${W}x${H}`;
    const hit = cache.get(key);
    if (hit) return hit;
    const page = pages[index];
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(W / base.width, H / base.height);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas_unavailable");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    const dx = Math.round((W - viewport.width) / 2);
    const dy = Math.round((H - viewport.height) / 2);
    ctx.save();
    ctx.translate(dx, dy);
    await page.render({
      canvasContext: ctx,
      canvas,
      viewport,
    } as unknown as Parameters<PdfPage["render"]>[0]).promise;
    ctx.restore();
    cache.clear();
    cache.set(key, canvas);
    return canvas;
  };
  const slides: SlideSpec[] = pages.map((page, index) => {
    const vp = page.getViewport({ scale: 1 });
    return {
      w: vp.width,
      h: vp.height,
      bg: "#FFFFFF",
      items: [],
      drawPage: async (ctx, W, H) => {
        const canvas = await renderPage(index, W, H);
        ctx.drawImage(canvas, 0, 0, W, H);
      },
    };
  });
  onPage?.(slides.length, slides.length);
  return slides;
}

export function isPdfFile(file: File): boolean {
  return /\.pdf$/i.test(file.name) || file.type === "application/pdf";
}
