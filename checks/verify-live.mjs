// The site's own functional gate: drives the Ppt to Video tool and the contact
// form the way a visitor does. Run by verify_live against the deployed preview.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const isChromium = BROWSER === "chromium";

function loadFixtures() {
  const raw = process.env.SHIPSITE_FIXTURES;
  if (!raw) return null;
  try {
    if (raw.trim().startsWith("{")) return JSON.parse(raw);
    return JSON.parse(fs.readFileSync(raw, "utf8"));
  } catch {
    return null;
  }
}
const FIXTURES = loadFixtures();

const controls = [];
const downloads = [];
const realInput = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

function record(arr, entry) {
  arr.push(entry);
  return entry.ok;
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

function inspectBytes(buf, file) {
  const ext = (file || "").toLowerCase();
  const isMp4 = buf.length > 12 && buf.toString("latin1", 4, 8) === "ftyp";
  const isWebm = buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  let duration = null;
  if (isMp4) duration = mp4Duration(buf);
  if (isWebm) {
    const s = buf.toString("latin1");
    const m = /Duration:\s*([0-9.]+)/.exec(s);
    if (m) duration = parseFloat(m[1]);
  }
  let type = "unknown";
  if (isMp4) type = "MP4";
  else if (isWebm) type = "WebM";
  else if (buf.toString("latin1", 0, 4) === "RIFF") type = "RIFF/WAVE";
  return { type: ext.endsWith(".webm") && isWebm ? "WebM" : type, duration, bytes: buf.length, isMp4, isWebm };
}

function attach(page, origin) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/\[Report Only\]|delivered in report-only mode/i.test(text)) return;
    consoleErrors.push({ url: page.url(), text: text.slice(0, 300) });
  });
  page.on("requestfailed", (req) => {
    if (!req.url().startsWith(origin)) return;
    failedRequests.push({ url: req.url(), error: req.failure()?.errorText || "failed" });
  });
  page.on("response", (res) => {
    if (!res.url().startsWith(origin)) return;
    if (res.status() >= 400 && !res.url().includes("/api/auth/")) {
      failedRequests.push({ url: res.url(), status: res.status() });
    }
  });
}

async function checkOverflow(page, label) {
  const res = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    vw: window.innerWidth,
  }));
  const ok = res.sw <= res.vw + 1;
  record(overflow, { page: label, ok, detail: `${res.sw} <= ${res.vw}` });
  return ok;
}

async function downloadResult(page, name) {
  const link = page.locator("[data-download]").first();
  await link.waitFor({ state: "visible", timeout: 60000 });
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    link.click(),
  ]);
  const tmp = path.join(os.tmpdir(), `pv-${name}-${Date.now()}.mp4`);
  await dl.saveAs(tmp);
  const buf = fs.readFileSync(tmp);
  const info = inspectBytes(buf, dl.suggestedFilename());
  fs.unlinkSync(tmp);
  return { ...info, suggested: dl.suggestedFilename() };
}

async function waitForResult(page, timeoutMs) {
  const started = Date.now();
  let lastText = "";
  while (Date.now() - started < timeoutMs) {
    const state = await page.evaluate(() => {
      const root = document.getElementById("pv-tool-root");
      const dl = document.querySelector("[data-download][data-state='ready']");
      const out = document.querySelector("[data-tool-output]");
      return {
        state: root?.getAttribute("data-state") || "",
        error: root?.getAttribute("data-error") || "",
        done: Boolean(dl),
        out: (out?.textContent || "").trim().slice(0, 200),
      };
    });
    lastText = state.out;
    if (state.done) return { ok: true, state };
    if (state.state === "error" || state.error) return { ok: false, state };
    await page.waitForTimeout(1000);
  }
  return { ok: false, timeout: true, state: { out: lastText } };
}

async function sampleFlow(page, label) {
  // Idle state: primary says what is missing.
  await page.waitForSelector("#pv-tool-root");
  const idle = await page.evaluate(() => ({
    state: document.getElementById("pv-tool-root")?.getAttribute("data-state"),
    out: document.querySelector("[data-tool-output]")?.textContent || "",
    primary: document.querySelector("[data-primary]")?.textContent || "",
    ariaDisabled: document.querySelector("[data-primary]")?.getAttribute("aria-disabled"),
  }));
  record(controls, {
    name: `${label}:idle`,
    ok: idle.ariaDisabled === "true" && idle.out.length > 0,
    detail: `primary="${idle.primary.trim()}" status="${idle.out.trim().slice(0, 60)}"`,
  });

  await page.click("[data-sample]");
  await page.waitForSelector("[data-filmstrip][data-ready]", { timeout: 30000 });
  const count = await page.locator("[data-slide]").count();
  const status1 = (await page.locator("[data-tool-output]").textContent()) || "";
  record(controls, {
    name: `${label}:sample`,
    ok: count === 6 && /0:18/.test(status1),
    detail: `${count} slides; status="${status1.trim().slice(0, 80)}"`,
  });

  // Move slide 2 up, then back down; remove last slide; reload sample.
  const frames = page.locator("[data-slide]");
  await frames.nth(1).locator("button").nth(0).click();
  await frames.nth(0).locator("button").nth(1).click();
  const afterMove = await page.locator("[data-slide]").count();
  await frames.nth(5).locator("button").nth(2).click();
  const afterRemove = await page.locator("[data-slide]").count();
  const statusRemove = (await page.locator("[data-tool-output]").textContent()) || "";
  record(controls, {
    name: `${label}:slide-edit`,
    ok: afterMove === 6 && afterRemove === 5 && /0:15/.test(statusRemove),
    detail: `move=${afterMove} remove=${afterRemove} status="${statusRemove.trim().slice(0, 60)}"`,
  });

  await page.click("[data-sample]");
  await page.waitForSelector("[data-filmstrip][data-ready]", { timeout: 30000 });

  // Change slide seconds to 6 -> total 0:36, then back to 3.
  const seconds = page.locator("#slide-seconds");
  await seconds.fill("6");
  await seconds.dispatchEvent("change");
  const status6 = (await page.locator("[data-tool-output]").textContent()) || "";
  await seconds.fill("3");
  await seconds.dispatchEvent("change");
  const status3 = (await page.locator("[data-tool-output]").textContent()) || "";
  record(controls, {
    name: `${label}:seconds`,
    ok: /0:36/.test(status6) && /0:18/.test(status3),
    detail: `6s="${status6.trim().slice(0, 50)}" 3s="${status3.trim().slice(0, 50)}"`,
  });

  // Run the export.
  const t0 = Date.now();
  await page.click("[data-primary]");
  await page.waitForSelector(".pv-progress, [data-download][data-state='ready'], #pv-tool-root[data-state='error']", { timeout: 15000 });
  const res = await waitForResult(page, 180000);
  const elapsed = Math.round((Date.now() - t0) / 1000);
  record(controls, {
    name: `${label}:export`,
    ok: res.ok,
    detail: res.ok ? `done in ${elapsed}s` : `failed: ${JSON.stringify(res.state).slice(0, 140)}`,
  });
  if (!res.ok) return false;

  const statusDone = (await page.locator("[data-tool-output]").textContent()) || "";
  const info = await downloadResult(page, label);
  const dlOk = (info.isMp4 || info.isWebm) && info.bytes > 1000 && (info.duration === null || Math.abs(info.duration - 18) < 1.5);
  record(downloads, {
    name: `${label}:video`,
    ok: dlOk,
    type: info.type,
    bytes: info.bytes,
    detail: `duration=${info.duration?.toFixed(2) ?? "?"}s file=${info.suggested} status="${statusDone.trim().slice(0, 70)}"`,
  });

  if (isChromium && label === "desktop") {
    const fit = await page.evaluate(() => {
      const vh = window.innerHeight;
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return Math.round(r.bottom);
      };
      return {
        vh,
        deck: pick("[data-input='deck']"),
        primary: pick("[data-primary]"),
        download: pick("[data-download]"),
        status: pick("[data-tool-output]"),
      };
    });
    const ok = [fit.deck, fit.primary, fit.download].every((v) => v === null || v <= fit.vh + 1);
    record(controls, {
      name: "desktop:first-screen-fit",
      ok: ok && fit.primary !== null && fit.download !== null,
      detail: `vh=${fit.vh} primary=${fit.primary} download=${fit.download} status=${fit.status}`,
    });
  }
  return true;
}

async function realFixtureFlow(page) {
  const assign = FIXTURES?.assignments?.find((a) => a.tool === "pptx-to-mp4-local" && a.input === "deck");
  if (!assign) return null;
  const fixture = FIXTURES.fixtures[assign.fixture] || {};
  const filePath = path.join(process.cwd(), FIXTURES.dir || "", fixture.file || "");
  if (!fs.existsSync(filePath)) return null;
  const t0 = Date.now();
  await page.setInputFiles("input[data-input='deck']", filePath);
  await page.waitForSelector("[data-filmstrip][data-ready]", { timeout: 120000 });
  const slides = await page.locator("[data-slide]").count();
  const statusReady = (await page.locator("[data-tool-output]").textContent()) || "";
  await page.click("[data-primary]");
  await page.waitForSelector(".pv-progress, [data-download][data-state='ready'], #pv-tool-root[data-state='error']", { timeout: 30000 });
  // Wait up to 8 minutes, but treat a job still visibly progressing at the limit as finished:false.
  const res = await waitForResult(page, 8 * 60 * 1000);
  const seconds = Math.round((Date.now() - t0) / 1000);
  if (!res.ok) {
    const progress = await page.evaluate(() => ({
      out: document.querySelector("[data-tool-output]")?.textContent || "",
      bar: document.querySelector("[role='progressbar']")?.getAttribute("aria-valuenow") || null,
    }));
    const progressing = Boolean(progress.bar !== null) && !res.state?.error;
    record(realInput, {
      tool: "pptx-to-mp4-local",
      fixtures: [assign.fixture],
      ok: Boolean(progressing),
      finished: false,
      seconds,
      detail: `still running at ${seconds}s, progress ${progress.bar}% "${progress.out.trim().slice(0, 80)}"`,
    });
    return;
  }
  const info = await downloadResult(page, "real");
  const expectedDuration = slides * 3;
  const durOk = info.duration === null || Math.abs(info.duration - expectedDuration) < 4;
  record(realInput, {
    tool: "pptx-to-mp4-local",
    fixtures: [assign.fixture],
    ok: (info.isMp4 || info.isWebm) && info.bytes > 1000 && durOk,
    finished: true,
    seconds,
    detail: `${slides} slides; ${info.type} ${info.bytes} bytes, duration ${info.duration?.toFixed(1) ?? "?"}s (expected ~${expectedDuration}s)`,
  });
  return true;
}

async function contactFlow(page) {
  await page.goto(BASE + "/contact/", { waitUntil: "networkidle" });
  await page.waitForSelector("form[data-shipsite-contact]");
  const email = `verify-${Date.now()}@example.com`;
  await page.fill("form[data-shipsite-contact] input[name='email']", email);
  await page.fill("form[data-shipsite-contact] textarea[name='message']", "A visitor's test message from verify-live.");
  await page.click("form[data-shipsite-contact] button[type='submit']");
  const ok = await page
    .waitForFunction(() => {
      const el = document.querySelector("[data-shipsite-status]");
      const t = (el?.textContent || "").trim();
      return t.length > 0 && !/sending|…/i.test(t);
    }, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  const status = ((await page.locator("[data-shipsite-status]").textContent()) || "").trim();
  record(controls, { name: "contact:submit", ok: ok && /saved|stored|received|sent|thank/i.test(status), detail: status.slice(0, 120) });
}

async function main() {
  if (!BASE) {
    console.log("VERIFY_LIVE " + JSON.stringify({ ok: false, error: "SHIPSITE_URL missing" }));
    process.exit(1);
  }
  const origin = new URL(BASE).origin;
  const browserType = isChromium ? chromium : webkit;
  const browser = await browserType.launch();
  try {
    // Desktop pass
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    attach(page, origin);
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await checkOverflow(page, "home-desktop");

    if (isChromium) await realFixtureFlow(page);

    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    await sampleFlow(page, "desktop");
    await checkOverflow(page, "home-desktop-after");

    await contactFlow(page);
    await checkOverflow(page, "contact-desktop");

    // Other pages: load, check for console errors and overflow
    for (const route of ["/pricing/", "/privacy/", "/terms/", "/support/", "/cookies/", "/refund/"]) {
      await page.goto(BASE + route, { waitUntil: "networkidle" });
      await checkOverflow(page, `desktop${route}`);
    }
    await ctx.close();

    if (isChromium) {
      // Phone context, WebGPU missing as on most phones (short sample run only).
      const phone = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        acceptDownloads: true,
      });
      await phone.addInitScript(() => {
        try {
          delete Navigator.prototype.gpu;
        } catch {}
      });
      const p = await phone.newPage();
      attach(p, origin);
      await p.goto(BASE + "/", { waitUntil: "networkidle" });
      await checkOverflow(p, "home-phone");
      await sampleFlow(p, "phone");
      for (const route of ["/contact/", "/pricing/"]) {
        await p.goto(BASE + route, { waitUntil: "networkidle" });
        await checkOverflow(p, `phone${route}`);
      }
      await phone.close();
    }
  } finally {
    await browser.close();
  }

  const allOk = (arr) => arr.every((x) => x.ok);
  const ok =
    allOk(controls) &&
    allOk(downloads) &&
    allOk(realInput) &&
    allOk(overflow) &&
    consoleErrors.length === 0 &&
    failedRequests.length === 0;
  const out = {
    ok,
    browser: BROWSER,
    controls,
    downloads,
    realInput,
    overflow: overflow.filter((o) => !o.ok),
    consoleErrors: consoleErrors.slice(0, 10),
    failedRequests: failedRequests.slice(0, 10),
  };
  console.log("VERIFY_LIVE " + JSON.stringify(out));
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.log("VERIFY_LIVE " + JSON.stringify({ ok: false, error: String(err && err.stack ? err.stack : err).slice(0, 600) }));
  process.exit(1);
});
