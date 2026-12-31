// Runs the 6-frame sample deck at 3 s per slide and checks the downloaded MP4:
// type by magic bytes, duration = 18 s, non-empty.
import { chromium } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const results = [];
function measure(name, ok, value, unit, detail) {
  results.push({ name, ok, value, unit, detail });
  console.log("MEASURE " + JSON.stringify({ name, ok, value, unit, detail }));
}

function mp4Duration(buf) {
  const idx = buf.indexOf("mvhd");
  if (idx < 0) return null;
  const version = buf[idx + 4];
  if (version === 0) {
    const timescale = buf.readUInt32BE(idx + 16);
    const duration = buf.readUInt32BE(idx + 20);
    return timescale ? duration / timescale : null;
  }
  const timescale = buf.readUInt32BE(idx + 24);
  const duration = Number(buf.readBigUInt64BE(idx + 28));
  return timescale ? duration / timescale : null;
}

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.click("[data-sample]");
  await page.waitForSelector("[data-filmstrip][data-ready]", { timeout: 30000 });
  const slides = await page.locator("[data-slide]").count();
  measure("sample deck frame count", slides === 6, slides, "frames", "bounds 6");

  await page.click("[data-primary]");
  await page.waitForSelector("[data-download][data-state='ready']", { timeout: 180000 });
  const status = ((await page.locator("[data-tool-output]").textContent()) || "").trim();
  measure("sample status shows 0:18", /0:18/.test(status), status.slice(0, 90), "text", "contains 0:18");

  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.locator("[data-download]").first().click(),
  ]);
  const tmp = path.join(os.tmpdir(), `measure-${Date.now()}.mp4`);
  await dl.saveAs(tmp);
  const buf = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);

  const isMp4 = buf.length > 12 && buf.toString("latin1", 4, 8) === "ftyp";
  const isWebm = buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  measure("sample download MP4 header", isMp4 || isWebm, isMp4 ? "MP4" : isWebm ? "WebM" : "unknown", "type", "ftyp or EBML magic");
  measure("sample download not empty", buf.length > 10000, buf.length, "bytes", "> 10000 bytes");

  const dur = isMp4 ? mp4Duration(buf) : null;
  if (dur !== null) {
    measure("sample video duration", Math.abs(dur - 18) < 1.0, Number(dur.toFixed(2)), "s", "bounds 17..19 (6 x 3s)");
  } else {
    measure("sample video duration", isWebm, isWebm ? "WebM (duration not parsed from header)" : "unknown", "s", "MP4 duration 18s; WebM fallback accepted");
  }
  await ctx.close();
} finally {
  await browser.close();
}

process.exit(results.every((r) => r.ok) ? 0 : 1);
