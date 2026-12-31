// PPTX reading: unzip in the browser, read the OOXML parts and turn each
// slide into drawable items. No network, no server.

import { strFromU8, unzipSync } from "fflate";
import type { ImageItem, Item, Para, Run, SlideSpec } from "./draw";

const EMU_PER_PX = 9525;

type Zip = Record<string, Uint8Array>;

function parseXml(bytes: Uint8Array | undefined): Document | null {
  if (!bytes) return null;
  const text = strFromU8(bytes);
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return null;
  return doc;
}

function resolvePath(baseDir: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = baseDir.split("/").filter(Boolean);
  for (const seg of target.split("/")) {
    if (seg === "." || seg === "") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

type Rel = { target: string; type: string };
type RelMap = Record<string, Rel>;

function parseRels(zip: Zip, partPath: string): RelMap {
  const slash = partPath.lastIndexOf("/");
  const dir = slash >= 0 ? partPath.slice(0, slash) : "";
  const file = slash >= 0 ? partPath.slice(slash + 1) : partPath;
  const relsPath = `${dir ? `${dir}/` : ""}_rels/${file}.rels`;
  const doc = parseXml(zip[relsPath]);
  const out: RelMap = {};
  if (!doc) return out;
  for (const el of Array.from(doc.getElementsByTagName("Relationship"))) {
    const id = el.getAttribute("Id");
    const target = el.getAttribute("Target");
    const type = el.getAttribute("Type") ?? "";
    if (id && target) out[id] = { target: resolvePath(dir, target), type };
  }
  return out;
}

type Theme = Record<string, string>;

function parseTheme(zip: Zip): Theme {
  const key = Object.keys(zip).find((k) => /^ppt\/theme\/theme\d+\.xml$/.test(k));
  const doc = key ? parseXml(zip[key]) : null;
  const theme: Theme = {
    dk1: "#000000",
    lt1: "#FFFFFF",
    dk2: "#1F2937",
    lt2: "#E5E7EB",
    accent1: "#0A5052",
    accent2: "#F0A63C",
    accent3: "#3F7371",
    accent4: "#5B7674",
    accent5: "#08292B",
    accent6: "#B9D2CE",
    tx1: "#000000",
    bg1: "#FFFFFF",
    tx2: "#1F2937",
    bg2: "#E5E7EB",
  };
  if (!doc) return theme;
  const scheme = doc.getElementsByTagName("a:clrScheme")[0];
  if (!scheme) return theme;
  for (const child of Array.from(scheme.children)) {
    const name = child.nodeName.replace(/^a:/, "");
    const srgb = child.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val");
    const sys = child.getElementsByTagName("a:sysClr")[0]?.getAttribute("lastClr");
    const val = srgb ?? sys;
    if (val) theme[name] = `#${val}`;
  }
  return theme;
}

function hexToCss(val: string | null | undefined): string | undefined {
  if (!val) return undefined;
  const clean = val.replace(/^#/, "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return undefined;
  return `#${clean}`;
}

function colorFrom(el: Element | undefined, theme: Theme, fallback: string): string {
  if (!el) return fallback;
  for (const child of Array.from(el.children)) {
    const tag = child.nodeName;
    if (tag === "a:srgbClr") {
      const hex = hexToCss(child.getAttribute("val"));
      if (hex) return hex;
    } else if (tag === "a:schemeClr") {
      const name = child.getAttribute("val") ?? "";
      const mapped = theme[name] ?? theme[name === "tx1" ? "dk1" : name === "bg1" ? "lt1" : name] ?? fallback;
      return mapped;
    } else if (tag === "a:sysClr") {
      const hex = hexToCss(child.getAttribute("lastClr"));
      if (hex) return hex;
    } else if (tag === "a:prstClr") {
      const name = child.getAttribute("val");
      if (name) return name;
    }
  }
  return fallback;
}

function solidFillOf(parent: Element | undefined, theme: Theme): string | undefined {
  if (!parent) return undefined;
  for (const child of Array.from(parent.children)) {
    if (child.nodeName === "a:solidFill") return colorFrom(child, theme, "#FFFFFF");
  }
  return undefined;
}

type Xfrm = { x: number; y: number; w: number; h: number };

function xfrmOf(el: Element | null | undefined): Xfrm | null {
  if (!el) return null;
  const xfrm = Array.from(el.children).find((c) => c.nodeName === "a:xfrm");
  if (!xfrm) return null;
  const off = Array.from(xfrm.children).find((c) => c.nodeName === "a:off");
  const ext = Array.from(xfrm.children).find((c) => c.nodeName === "a:ext");
  if (!off || !ext) return null;
  const x = Number(off.getAttribute("x") ?? 0) / EMU_PER_PX;
  const y = Number(off.getAttribute("y") ?? 0) / EMU_PER_PX;
  const w = Number(ext.getAttribute("cx") ?? 0) / EMU_PER_PX;
  const h = Number(ext.getAttribute("cy") ?? 0) / EMU_PER_PX;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

function firstChild(parent: Element | undefined, name: string): Element | undefined {
  if (!parent) return undefined;
  return Array.from(parent.children).find((c) => c.nodeName === name);
}

function runFrom(rPr: Element | undefined, text: string, theme: Theme, defaultSize: number): Run {
  const szAttr = rPr?.getAttribute("sz");
  const size = szAttr ? Number(szAttr) / 100 : defaultSize;
  const fill = firstChild(rPr, "a:solidFill") ?? rPr?.getElementsByTagName("a:solidFill")[0];
  return {
    text,
    bold: rPr?.getAttribute("b") === "1" || rPr?.getAttribute("b") === "true",
    italic: rPr?.getAttribute("i") === "1" || rPr?.getAttribute("i") === "true",
    size: Number.isFinite(size) && size > 0 ? size * (96 / 72) : defaultSize * (96 / 72),
    color: colorFrom(fill, theme, "#08292B"),
  };
}

function parseTextBody(
  txBody: Element,
  theme: Theme,
  defaultSize: number,
  defaultColor: string,
): { paras: Para[]; anchor: "top" | "middle" | "bottom" } {
  const bodyPr = firstChild(txBody, "a:bodyPr");
  const anchorAttr = bodyPr?.getAttribute("anchor");
  const anchor = anchorAttr === "ctr" ? "middle" : anchorAttr === "b" ? "bottom" : "top";
  const paras: Para[] = [];
  for (const p of Array.from(txBody.getElementsByTagName("a:p"))) {
    const pPr = firstChild(p, "a:pPr");
    const algn = pPr?.getAttribute("algn");
    const align: Para["align"] = algn === "ctr" ? "center" : algn === "r" ? "right" : "left";
    const hasBullet = !!pPr && (firstChild(pPr, "a:buChar") !== undefined || firstChild(pPr, "a:buAutoNum") !== undefined);
    const runs: Run[] = [];
    for (const child of Array.from(p.children)) {
      if (child.nodeName === "a:r") {
        const rPr = firstChild(child, "a:rPr");
        const t = firstChild(child, "a:t")?.textContent ?? "";
        if (t.length > 0) runs.push(runFrom(rPr, t, theme, defaultSize));
      } else if (child.nodeName === "a:br") {
        runs.push({ text: "\n", size: defaultSize * (96 / 72), color: defaultColor });
      } else if (child.nodeName === "a:fld") {
        const t = firstChild(child, "a:t")?.textContent ?? "";
        if (t.length > 0) runs.push(runFrom(firstChild(child, "a:rPr"), t, theme, defaultSize));
      }
    }
    if (runs.length > 0 && runs.some((r) => r.text.trim().length > 0)) {
      paras.push({ runs, align, bullet: hasBullet });
    }
  }
  return { paras, anchor };
}

type PhInfo = { type: string; idx: string };

function placeholderOf(sp: Element): PhInfo | null {
  const nv = firstChild(sp, "p:nvSpPr") ?? firstChild(sp, "p:nvPicPr") ?? firstChild(sp, "p:nvGraphicFramePr");
  const nvPr = firstChild(nv, "p:nvPr");
  const ph = firstChild(nvPr, "p:ph");
  if (!ph) return null;
  return { type: ph.getAttribute("type") ?? "body", idx: ph.getAttribute("idx") ?? "0" };
}

type PhMap = Map<string, Xfrm>;

function placeholderMap(doc: Document | null): PhMap {
  const map: PhMap = new Map();
  if (!doc) return map;
  for (const sp of Array.from(doc.getElementsByTagName("p:sp"))) {
    const ph = placeholderOf(sp);
    if (!ph) continue;
    const spPr = firstChild(sp, "p:spPr");
    const xfrm = xfrmOf(spPr);
    if (!xfrm) continue;
    map.set(`idx:${ph.idx}`, xfrm);
    map.set(`type:${ph.type}`, xfrm);
  }
  return map;
}

function lookupPlaceholder(map: PhMap, ph: PhInfo): Xfrm | null {
  return map.get(`idx:${ph.idx}`) ?? map.get(`type:${ph.type}`) ?? (ph.type === "title" || ph.type === "ctrTitle" ? map.get("type:title") : null) ?? null;
}

async function imageItemFromPic(pic: Element, rels: RelMap, zip: Zip, W: number, H: number): Promise<ImageItem | null> {
  const spPr = firstChild(pic, "p:spPr");
  const xfrm = xfrmOf(spPr) ?? xfrmOf(pic) ?? null;
  if (!xfrm) return null;
  const blip = pic.getElementsByTagName("a:blip")[0];
  const embedId = blip?.getAttribute("r:embed") ?? blip?.getAttribute("embed");
  if (!embedId) return null;
  const rel = rels[embedId];
  if (!rel) return null;
  const bytes = zip[rel.target];
  if (!bytes) return null;
  try {
    const blob = new Blob([bytes as BlobPart]);
    const bitmap = await createImageBitmap(blob);
    return { k: "img", x: xfrm.x, y: xfrm.y, w: Math.min(xfrm.w, W * 4), h: Math.min(xfrm.h, H * 4), src: bitmap };
  } catch {
    return null;
  }
}

function tableItems(frame: Element, theme: Theme): Item[] {
  const tbl = frame.getElementsByTagName("a:tbl")[0];
  if (!tbl) return [];
  const items: Item[] = [];
  const xfrm = xfrmOf(firstChild(frame, "p:xfrm") ? frame : firstChild(frame, "p:xfrm") ?? frame) ?? null;
  const gridCols = Array.from(tbl.getElementsByTagName("a:gridCol")).map((c) => Number(c.getAttribute("w") ?? 0) / EMU_PER_PX);
  const rows = Array.from(tbl.getElementsByTagName("a:tr"));
  let y = xfrm?.y ?? 80;
  const x0 = xfrm?.x ?? 80;
  rows.forEach((tr, rowIndex) => {
    const rowH = Number(tr.getAttribute("h") ?? 0) / EMU_PER_PX || 40;
    let x = x0;
    const cells = Array.from(tr.children).filter((c) => c.nodeName === "a:tc");
    cells.forEach((tc, colIndex) => {
      const colW = gridCols[colIndex] ?? 120;
      const txBody = firstChild(tc, "a:txBody");
      const fill = solidFillOf(firstChild(tc, "a:tcPr"), theme);
      if (fill) items.push({ k: "rect", x, y, w: colW, h: rowH, fill });
      if (txBody) {
        const { paras } = parseTextBody(txBody, theme, 14, "#08292B");
        if (paras.length > 0) {
          items.push({
            k: "text",
            x: x + 6,
            y: y + 4,
            w: colW - 12,
            h: rowH - 8,
            paras: paras.map((p, i) => ({ ...p, bullet: false, runs: p.runs.map((r) => ({ ...r, bold: i === 0 && rowIndex === 0 ? true : r.bold, size: Math.min(r.size, 20) })) })),
          });
        }
      }
      x += colW;
    });
    y += rowH;
  });
  return items;
}

async function collectShapes(
  tree: Element,
  rels: RelMap,
  zip: Zip,
  theme: Theme,
  layoutPh: PhMap,
  W: number,
  H: number,
  out: Item[],
): Promise<void> {
  for (const node of Array.from(tree.children)) {
    const name = node.nodeName;
    if (name === "p:sp") {
      const ph = placeholderOf(node);
      const spPr = firstChild(node, "p:spPr");
      let xfrm = xfrmOf(spPr);
      if (!xfrm && ph) xfrm = lookupPlaceholder(layoutPh, ph);
      if (!xfrm && ph) {
        if (ph.type === "title" || ph.type === "ctrTitle") {
          xfrm = { x: 60, y: 40, w: W - 120, h: 110 };
        } else {
          xfrm = { x: 60, y: 170, w: W - 120, h: H - 220 };
        }
      }
      if (!xfrm) continue;
      const fill = solidFillOf(spPr, theme);
      const lineFill = firstChild(spPr, "a:ln") ? solidFillOf(firstChild(spPr, "a:ln"), theme) : undefined;
      if (fill || lineFill) {
        const hasText = !!firstChild(node, "p:txBody")?.getElementsByTagName("a:t").length;
        if (!hasText || fill) {
          out.push({
            k: "rect",
            x: xfrm.x,
            y: xfrm.y,
            w: xfrm.w,
            h: xfrm.h,
            fill: hasText ? undefined : fill,
            stroke: lineFill,
            strokeWidth: 1.5,
            radius: 0,
          });
        }
      }
      const txBody = firstChild(node, "p:txBody");
      if (txBody) {
        const isTitle = ph?.type === "title" || ph?.type === "ctrTitle";
        const defaultSize = isTitle ? 36 : 20;
        const { paras, anchor } = parseTextBody(txBody, theme, defaultSize, "#08292B");
        if (paras.length > 0) {
          out.push({
            k: "text",
            x: xfrm.x + 6,
            y: xfrm.y + 4,
            w: Math.max(20, xfrm.w - 12),
            h: Math.max(20, xfrm.h - 8),
            paras,
            anchor,
          });
        }
      }
    } else if (name === "p:pic") {
      const pic = await imageItemFromPic(node, rels, zip, W, H);
      if (pic) out.push(pic);
    } else if (name === "p:grpSp") {
      await collectShapes(node, rels, zip, theme, layoutPh, W, H, out);
    } else if (name === "p:graphicFrame") {
      out.push(...tableItems(node, theme));
    }
  }
}

function slideBackground(doc: Document, theme: Theme): string {
  const bg = doc.getElementsByTagName("p:bg")[0];
  if (!bg) return "#FFFFFF";
  const fill = solidFillOf(firstChild(bg, "p:bgPr"), theme);
  if (fill) return fill;
  const bgRef = bg.getElementsByTagName("a:schemeClr")[0];
  if (bgRef) {
    const name = bgRef.getAttribute("val") ?? "";
    return theme[name] ?? "#FFFFFF";
  }
  return "#FFFFFF";
}

export async function parsePptx(buf: ArrayBuffer): Promise<SlideSpec[]> {
  const zip = unzipSync(new Uint8Array(buf)) as Zip;
  const pres = parseXml(zip["ppt/presentation.xml"]);
  if (!pres) throw new Error("not_a_pptx");
  const theme = parseTheme(zip);
  const sldSz = pres.getElementsByTagName("p:sldSz")[0];
  const W = Number(sldSz?.getAttribute("cx") ?? 12192000) / EMU_PER_PX;
  const H = Number(sldSz?.getAttribute("cy") ?? 6858000) / EMU_PER_PX;
  const presRels = parseRels(zip, "ppt/presentation.xml");
  const order: string[] = [];
  for (const idEl of Array.from(pres.getElementsByTagName("p:sldId"))) {
    const rid = idEl.getAttribute("r:id") ?? idEl.getAttribute("id") ?? "";
    const rel = presRels[rid];
    if (rel && zip[rel.target]) order.push(rel.target);
  }
  if (order.length === 0) {
    const slideKeys = Object.keys(zip)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
      .sort((a, b) => Number(a.match(/slide(\d+)/)?.[1] ?? 0) - Number(b.match(/slide(\d+)/)?.[1] ?? 0));
    order.push(...slideKeys);
  }
  const slides: SlideSpec[] = [];
  for (const slidePath of order) {
    const doc = parseXml(zip[slidePath]);
    if (!doc) continue;
    const rels = parseRels(zip, slidePath);
    let layoutDoc: Document | null = null;
    const layoutRel = Object.values(rels).find((r) => r.type.endsWith("/slideLayout"));
    if (layoutRel) layoutDoc = parseXml(zip[layoutRel.target]);
    const layoutPh = placeholderMap(layoutDoc);
    const items: Item[] = [];
    const tree = doc.getElementsByTagName("p:spTree")[0];
    if (tree) await collectShapes(tree, rels, zip, theme, layoutPh, W, H, items);
    const bg = slideBackground(doc, theme) === "#FFFFFF" && layoutDoc ? slideBackground(layoutDoc, theme) : slideBackground(doc, theme);
    slides.push({ w: W, h: H, bg, items });
    if (slides.length > 400) break;
  }
  return slides;
}
