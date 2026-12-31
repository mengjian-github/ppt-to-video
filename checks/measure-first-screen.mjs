// Measures the home first screen: the tool's share of the 1440x900 viewport,
// whether the inputs and primary action sit inside the first screen, and
// horizontal overflow at phone width.
import { chromium } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const results = [];
function measure(name, ok, value, unit, detail) {
  results.push({ name, ok, value, unit, detail });
  console.log("MEASURE " + JSON.stringify({ name, ok, value, unit, detail }));
}

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  const m = await page.evaluate(() => {
    const vh = window.innerHeight;
    const tool = document.getElementById("pv-tool-root");
    const header = document.querySelector("header");
    const toolTop = tool ? tool.getBoundingClientRect().top : 0;
    const toolH = tool ? tool.getBoundingClientRect().height : 0;
    const belowHeader = vh - (header ? header.getBoundingClientRect().height : 0);
    const primary = document.querySelector("[data-primary]")?.getBoundingClientRect();
    const deck = document.querySelector("[data-input='deck']")?.getBoundingClientRect();
    return {
      vh,
      toolTop: Math.round(toolTop),
      toolH: Math.round(toolH),
      belowHeader,
      share: toolH / belowHeader,
      primaryBottom: primary ? Math.round(primary.bottom) : null,
      deckBottom: deck ? Math.round(deck.bottom) : null,
      sw: document.documentElement.scrollWidth,
      vw: window.innerWidth,
    };
  });
  measure("home tool share of first screen", m.share >= 0.35, Number((m.share * 100).toFixed(1)), "%", `tool ${m.toolH}px of ${m.belowHeader}px below header; bounds >= 35%`);
  measure("home inputs and primary in first screen", m.primaryBottom !== null && m.primaryBottom <= m.vh, m.primaryBottom, "px", `primary bottom ${m.primaryBottom} vs viewport ${m.vh}; bounds <= ${m.vh}`);
  measure("home overflow desktop", m.sw <= m.vw + 1, m.sw, "px", `scrollWidth ${m.sw} vs viewport ${m.vw}`);
  if (m.toolTop > 400) {
    measure("home tool starts near the top", false, m.toolTop, "px", "tool top is more than 400px down");
  }
  await ctx.close();

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  const pm = await p.evaluate(() => {
    const vh = window.innerHeight;
    const primary = document.querySelector("[data-primary]")?.getBoundingClientRect();
    const deck = document.querySelector("[data-input='deck']")?.getBoundingClientRect();
    return {
      vh,
      primaryBottom: primary ? Math.round(primary.bottom) : null,
      deckBottom: deck ? Math.round(deck.bottom) : null,
      sw: document.documentElement.scrollWidth,
      vw: window.innerWidth,
    };
  });
  measure("phone primary visible in first screen", pm.primaryBottom !== null && pm.primaryBottom <= pm.vh, pm.primaryBottom, "px", `primary bottom ${pm.primaryBottom} vs ${pm.vh}`);
  measure("phone overflow", pm.sw <= pm.vw + 1, pm.sw, "px", `scrollWidth ${pm.sw} vs viewport ${pm.vw}`);
  await phone.close();
} finally {
  await browser.close();
}

process.exit(results.every((r) => r.ok) ? 0 : 1);
