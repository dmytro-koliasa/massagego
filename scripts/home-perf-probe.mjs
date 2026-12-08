import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.HOME_PERF_BASE_URL ?? "http://127.0.0.1:3000";
const OUT = path.join("tmp", "home-perf-report.json");

async function measure() {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);

  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: (500 * 1024) / 8,
    uploadThroughput: (500 * 1024) / 8,
    connectionType: "cellular3g",
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const navStart = Date.now();
  await page.goto(`${BASE}/`, { waitUntil: "commit", timeout: 180_000 });
  const navCommitMs = Date.now() - navStart;

  const waitMs = (fn) =>
    page
      .waitForFunction(fn, { timeout: 60_000 })
      .then(() => Date.now() - navStart)
      .catch(() => null);

  const heroReadyMs = await waitMs(() => {
    const imgs = [...document.images].filter((i) =>
      /hero\.webp|hero\.jpg/.test(i.currentSrc || i.src),
    );
    return imgs.length >= 1 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  });

  const cardsReadyMs = await waitMs(() => {
    const imgs = [...document.querySelectorAll("img[data-home-card]")];
    return imgs.length >= 2 && imgs.every((i) => i.complete && i.naturalWidth > 0);
  });

  const overlayGoneMs = await waitMs(() => {
    const el = document.getElementById("home-media-preloader");
    return !el || el.hidden === true;
  });

  await page.waitForTimeout(2500);

  const perf = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");
    const paint = performance.getEntriesByType("paint");
    const mapRes = (pred) =>
      resources
        .filter((r) => pred(r.name))
        .map((r) => ({
          name: r.name.replace(location.origin, "").slice(0, 140),
          transferKB: Math.round(((r.transferSize || r.encodedBodySize) / 1024) * 10) / 10,
          durationMs: Math.round(r.duration),
          startMs: Math.round(r.startTime),
          endMs: Math.round(r.responseEnd),
          initiator: r.initiatorType,
        }))
        .sort((a, b) => b.endMs - a.endMs);

    const sumKB = (pred) =>
      Math.round(
        resources
          .filter((r) => pred(r))
          .reduce((s, r) => s + (r.transferSize || r.encodedBodySize), 0) / 1024,
      );

    return {
      nav: nav
        ? {
            ttfbMs: Math.round(nav.responseStart),
            domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
            loadEventMs: Math.round(nav.loadEventEnd),
            transferKB: Math.round((nav.transferSize / 1024) * 10) / 10,
          }
        : null,
      paint: Object.fromEntries(paint.map((p) => [p.name, Math.round(p.startTime)])),
      images: mapRes(
        (u) =>
          u.includes("/media/") ||
          u.includes("/_next/image") ||
          u.includes(".webp"),
      ),
      scriptsTop: mapRes((u) => u.includes("/_next/") && u.endsWith(".js")).slice(0, 10),
      fonts: mapRes((u) => /\.(woff2?|ttf|otf)(\?|$)/i.test(u)),
      totals: {
        imageKB: sumKB(
          (r) =>
            r.initiatorType === "img" ||
            r.name.includes("/media/") ||
            r.name.includes("/_next/image"),
        ),
        scriptKB: sumKB(
          (r) =>
            r.initiatorType === "script" ||
            (r.name.includes("/_next/") && r.name.endsWith(".js")),
        ),
        fontKB: sumKB((r) => /\.(woff2?|ttf|otf)/i.test(r.name)),
      },
    };
  });

  await browser.close();
  return {
    network: "500kbps, 400ms RTT, 4x CPU",
    wallClockFromNav: {
      navCommitMs,
      heroReadyMs,
      cardsReadyMs,
      overlayGoneMs,
      gapCardsToOverlayMs:
        cardsReadyMs != null && overlayGoneMs != null
          ? overlayGoneMs - cardsReadyMs
          : null,
    },
    perf,
  };
}

fs.mkdirSync("tmp", { recursive: true });
console.log("Warm...");
{
  const b = await chromium.launch({ headless: true });
  const p = await b.newPage();
  await p.goto(`${BASE}/`, { waitUntil: "networkidle", timeout: 180_000 });
  await b.close();
}
console.log("Measure...");
const report = await measure();
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
