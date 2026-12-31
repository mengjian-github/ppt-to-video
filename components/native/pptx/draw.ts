// Slide rendering: turns a parsed deck (or sample) into pixels on a canvas.
// Everything here is pure canvas 2D so the same code draws thumbnails, the
// filmstrip preview and the exported video frames.

export type Run = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  size: number;
  color: string;
  font?: string;
};

export type Para = {
  runs: Run[];
  align: "left" | "center" | "right";
  bullet?: boolean;
};

export type TextItem = {
  k: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  paras: Para[];
  anchor?: "top" | "middle" | "bottom";
};

export type RectItem = {
  k: "rect";
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
};

export type ImageItem = {
  k: "img";
  x: number;
  y: number;
  w: number;
  h: number;
  src: CanvasImageSource;
};

export type Item = TextItem | RectItem | ImageItem;

export type SlideSpec = {
  w: number;
  h: number;
  bg: string;
  items: Item[];
  /** Set when the slide is a rendered page (PDF) drawn on demand. */
  drawPage?: (ctx: CanvasRenderingContext2D, W: number, H: number) => Promise<void>;
};

const FONT_STACK = '"Instrument Sans", "Helvetica Neue", Arial, sans-serif';

export function fontString(run: Run, sizeScale = 1): string {
  const weight = run.bold ? "700" : "400";
  const style = run.italic ? "italic " : "";
  const px = Math.max(6, run.size * sizeScale);
  return `${style}${weight} ${px}px ${run.font || FONT_STACK}`;
}

/** Pick the video frame size: 1280 on the long side, both dimensions even. */
export function fitVideoSize(w: number, h: number): { width: number; height: number } {
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  if (w >= h) {
    const width = 1280;
    return { width, height: even((width * h) / w) };
  }
  const height = 1280;
  return { width: even((height * w) / h), height };
}

type Glyph = { text: string; run: Run; width: number; space: boolean };
type Line = { glyphs: Glyph[]; width: number; size: number; align: "left" | "center" | "right"; bullet: boolean };

function glyphsOfParagraph(ctx: CanvasRenderingContext2D, para: Para, scale: number): Glyph[] {
  const out: Glyph[] = [];
  for (const run of para.runs) {
    ctx.font = fontString(run, scale);
    const pieces = run.text.split(/(\s+)/u).filter((s) => s.length > 0);
    for (const piece of pieces) {
      if (/^\s+$/u.test(piece)) {
        out.push({ text: " ", run, width: ctx.measureText(" ").width, space: true });
      } else if (/[\u3000-\u9fff\uac00-\ud7af]/u.test(piece)) {
        for (const ch of Array.from(piece)) {
          out.push({ text: ch, run, width: ctx.measureText(ch).width, space: false });
        }
      } else {
        out.push({ text: piece, run, width: ctx.measureText(piece).width, space: false });
      }
    }
  }
  return out;
}

function wrapParagraph(
  ctx: CanvasRenderingContext2D,
  para: Para,
  scale: number,
  maxWidth: number,
): Line[] {
  const glyphs = glyphsOfParagraph(ctx, para, scale);
  const lines: Line[] = [];
  const indent = para.bullet ? 20 : 0;
  const limit = Math.max(20, maxWidth - indent);
  let current: Glyph[] = [];
  let width = 0;
  let size = 12;
  const flush = () => {
    let end = current.length;
    while (end > 0 && current[end - 1].space) end -= 1;
    if (end > 0) {
      const kept = current.slice(0, end);
      const w = kept.reduce((a, g) => a + g.width, 0);
      lines.push({ glyphs: kept, width: w, size, align: para.align, bullet: false });
    }
    current = [];
    width = 0;
    size = 12;
  };
  for (const g of glyphs) {
    if (current.length === 0 && g.space) continue;
    const next = width + g.width;
    if (!g.space && current.length > 0 && next > limit) {
      flush();
    }
    current.push(g);
    width += g.width;
    size = Math.max(size, g.run.size * scale);
  }
  flush();
  if (lines.length > 0) lines[0].bullet = !!para.bullet;
  return lines;
}

function layoutText(
  ctx: CanvasRenderingContext2D,
  item: TextItem,
  scale: number,
): { lines: Line[]; total: number } {
  const lines: Line[] = [];
  const boxW = Math.max(20, item.w);
  for (const para of item.paras) {
    const wrapped = wrapParagraph(ctx, para, scale, boxW);
    for (const line of wrapped) lines.push(line);
  }
  const total = lines.reduce((sum, l) => sum + Math.ceil(l.size * 1.24), 0);
  return { lines, total };
}

function drawTextItem(ctx: CanvasRenderingContext2D, item: TextItem): void {
  const boxX = item.x;
  const boxY = item.y;
  const boxW = Math.max(20, item.w);
  const boxH = Math.max(20, item.h);
  const scales = [1, 0.86, 0.74, 0.62, 0.5, 0.42];
  let chosen = scales[scales.length - 1];
  let laid = layoutText(ctx, item, chosen);
  for (const s of scales) {
    const attempt = layoutText(ctx, item, s);
    if (attempt.total <= boxH) {
      chosen = s;
      laid = attempt;
      break;
    }
  }
  const { lines, total } = laid;
  if (lines.length === 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.clip();
  const anchor = item.anchor ?? "top";
  let y =
    anchor === "middle"
      ? boxY + Math.max(0, (boxH - total) / 2)
      : anchor === "bottom"
        ? boxY + Math.max(0, boxH - total)
        : boxY;
  ctx.textBaseline = "top";
  for (const line of lines) {
    const lineHeight = Math.ceil(line.size * 1.24);
    let x =
      line.align === "center"
        ? boxX + (boxW - line.width) / 2
        : line.align === "right"
          ? boxX + boxW - line.width
          : boxX;
    if (line.bullet) {
      ctx.fillStyle = line.glyphs[0]?.run.color ?? "#08292B";
      ctx.font = fontString(line.glyphs[0]?.run ?? { text: "", size: line.size, color: "#000" }, chosen);
      ctx.fillText("•", x, y);
      x += 20;
    }
    let i = 0;
    while (i < line.glyphs.length) {
      const run = line.glyphs[i].run;
      let text = "";
      let w = 0;
      while (
        i < line.glyphs.length &&
        line.glyphs[i].run === run
      ) {
        text += line.glyphs[i].text;
        w += line.glyphs[i].width;
        i += 1;
      }
      ctx.font = fontString(run, chosen);
      ctx.fillStyle = run.color || "#08292B";
      ctx.fillText(text, x, y);
      x += w;
    }
    y += lineHeight;
  }
  ctx.restore();
}

function drawRectItem(ctx: CanvasRenderingContext2D, item: RectItem): void {
  ctx.save();
  if (item.radius && typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(item.x, item.y, item.w, item.h, item.radius);
    if (item.fill) {
      ctx.fillStyle = item.fill;
      ctx.fill();
    }
    if (item.stroke) {
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = item.strokeWidth ?? 1;
      ctx.stroke();
    }
  } else {
    if (item.fill) {
      ctx.fillStyle = item.fill;
      ctx.fillRect(item.x, item.y, item.w, item.h);
    }
    if (item.stroke) {
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = item.strokeWidth ?? 1;
      ctx.strokeRect(item.x, item.y, item.w, item.h);
    }
  }
  ctx.restore();
}

export async function drawSlide(
  ctx: CanvasRenderingContext2D,
  spec: SlideSpec,
  W: number,
  H: number,
): Promise<void> {
  if (spec.drawPage) {
    ctx.save();
    ctx.fillStyle = spec.bg || "#FFFFFF";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    await spec.drawPage(ctx, W, H);
    return;
  }
  const s = Math.min(W / spec.w, H / spec.h);
  const ox = (W - spec.w * s) / 2;
  const oy = (H - spec.h * s) / 2;
  ctx.save();
  ctx.fillStyle = spec.bg || "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  for (const item of spec.items) {
    if (item.k === "rect") drawRectItem(ctx, item);
    else if (item.k === "text") drawTextItem(ctx, item);
    else if (item.k === "img") {
      try {
        ctx.drawImage(item.src, item.x, item.y, item.w, item.h);
      } catch {
        // An image that failed to decode leaves its frame empty rather than
        // breaking the whole slide.
      }
    }
  }
  ctx.restore();
}

export async function renderThumbnail(spec: SlideSpec, width = 256): Promise<string> {
  const size = fitVideoSize(spec.w, spec.h);
  const ratio = size.height / size.width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.max(2, Math.round(width * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  await drawSlide(ctx, spec, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
