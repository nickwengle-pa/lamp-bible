/**
 * Builds the iPhone and iPad startup images in public/splash/.
 *
 * iOS shows an apple-touch-startup-image while a Home Screen app opens, but
 * only one whose size matches the device exactly. Each image here is a
 * screenshot of Lamp's own launch screen (src/components/LaunchSplash.tsx),
 * taken while the sign-in check is held open, so the system splash and the
 * app's first frame are the same picture.
 *
 * Usage: start the dev server (npm run dev), then
 *   node scripts/build-splash-images.mjs [http://localhost:3001]
 * Writes the PNGs and prints the list to paste into STARTUP_IMAGES in
 * src/app/layout.tsx if the device list changes.
 */
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import path from "node:path";

// Playwright is not a project dependency; use the one installed on this machine.
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.argv[2] || "http://localhost:3001";
const OUT = path.resolve("public/splash");

// Portrait CSS size and pixel ratio for each screen size Apple ships.
export const DEVICES = [
  { w: 375, h: 667, dpr: 2 }, // iPhone SE (2nd, 3rd), 8
  { w: 414, h: 736, dpr: 3 }, // iPhone 8 Plus
  { w: 375, h: 812, dpr: 3 }, // iPhone X, XS, 11 Pro, 12 mini, 13 mini
  { w: 414, h: 896, dpr: 2 }, // iPhone XR, 11
  { w: 414, h: 896, dpr: 3 }, // iPhone XS Max, 11 Pro Max
  { w: 390, h: 844, dpr: 3 }, // iPhone 12, 13, 14, 16e
  { w: 428, h: 926, dpr: 3 }, // iPhone 12/13 Pro Max, 14 Plus
  { w: 393, h: 852, dpr: 3 }, // iPhone 14 Pro, 15, 15 Pro, 16
  { w: 430, h: 932, dpr: 3 }, // iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { w: 402, h: 874, dpr: 3 }, // iPhone 16 Pro, 17, 17 Pro
  { w: 420, h: 912, dpr: 3 }, // iPhone Air
  { w: 440, h: 956, dpr: 3 }, // iPhone 16 Pro Max, 17 Pro Max
  { w: 744, h: 1133, dpr: 2 }, // iPad mini (6th, 7th)
  { w: 810, h: 1080, dpr: 2 }, // iPad (9th)
  { w: 820, h: 1180, dpr: 2 }, // iPad (10th), iPad Air (4th, 5th)
  { w: 834, h: 1194, dpr: 2 }, // iPad Pro 11", iPad Air 11"
  { w: 1024, h: 1366, dpr: 2 }, // iPad Pro 12.9", iPad Air 13"
];

const browser = await chromium.launch();
await mkdir(OUT, { recursive: true });
const lines = [];
for (const d of DEVICES) {
  const context = await browser.newContext({
    viewport: { width: d.w, height: d.h },
    deviceScaleFactor: d.dpr,
    reducedMotion: "reduce", // hold the flame still
    colorScheme: "light",
  });
  const page = await context.newPage();
  // Never answer the sign-in check, so the launch screen stays up.
  await page.route("**/api/auth/me", () => new Promise(() => {}));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[aria-label="Opening Lamp"]');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const name = `launch-${d.w * d.dpr}x${d.h * d.dpr}.png`;
  await page.screenshot({ path: path.join(OUT, name) });
  lines.push(`  { w: ${d.w}, h: ${d.h}, dpr: ${d.dpr} }, // ${name}`);
  await context.close();
}
await browser.close();
console.log(`Wrote ${DEVICES.length} images to ${OUT}`);
console.log(lines.join("\n"));
