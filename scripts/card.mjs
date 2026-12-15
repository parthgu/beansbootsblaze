#!/usr/bin/env node
/**
 * Saves the picture that shows when the site is shared in a message or a post.
 *
 * It is a page of the site (/lab/card), so it uses the same type, colours and portraits
 * as everything else. This starts the dev server, opens that page in your installed
 * Chrome, and photographs it into src/app/opengraph-image.png.
 *
 * Run `npm run card` after `npm run portraits`, or after changing the site's name or blurb.
 * Set CHROME_PATH if Chrome is not in the usual place.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'app', 'opengraph-image.png');
const PORT = 5198;
const CHROME =
  process.env.CHROME_PATH ??
  {
    darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  }[process.platform] ??
  '/usr/bin/google-chrome';

const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'next'), ['dev', '-p', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
let browser;

try {
  const url = `http://localhost:${PORT}/lab/card`;
  for (let tries = 0; ; tries++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      /* not up yet */
    }
    if (tries > 120) throw new Error('The dev server did not start.');
    await new Promise((r) => setTimeout(r, 500));
  }

  browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  // Next's own badge sits in the corner while developing. Keep it out of the picture.
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
  const card = await page.waitForSelector('[data-card]');
  const shot = await card.screenshot({ type: 'png' });
  const png = await sharp(shot).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();
  await sharp(png).toFile(OUT);
  console.log(`opengraph-image.png  ${Math.round(png.length / 1024)} KB`);
} finally {
  await browser?.close();
  server.kill();
}
