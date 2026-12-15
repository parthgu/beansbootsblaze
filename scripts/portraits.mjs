#!/usr/bin/env node
/**
 * Saves each dog's portrait as an image file.
 *
 * The portraits are the same voxel models as the park, which need a browser to draw.
 * Rather than make every visitor's browser do that, this draws them once: it starts the
 * dev server, opens /lab/portraits in your installed Chrome, and writes what it finds to
 *
 *   public/portraits/<dog>-<kind>.<hash>.webp   (kind: pack, page or face)
 *   src/data/portraits.json
 *
 * Run `npm run portraits` after changing a dog's look, a pose or a cushion colour.
 * Set CHROME_PATH if Chrome is not in the usual place.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'portraits');
const MANIFEST = path.join(ROOT, 'src', 'data', 'portraits.json');
const PORT = 5199;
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
  const url = `http://localhost:${PORT}/lab/portraits`;
  for (let tries = 0; ; tries++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      /* not up yet */
    }
    if (tries > 120) throw new Error('The dev server did not start.');
    await new Promise((r) => setTimeout(r, 500));
  }

  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=default'],
  });
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.querySelectorAll('img[data-portrait]').length >= 9, { timeout: 60000 });
  const shots = await page.$$eval('img[data-portrait]', (imgs) => imgs.map((img) => ({ key: img.dataset.portrait, url: img.src })));

  await fs.mkdir(OUT, { recursive: true });
  const manifest = {};
  const keep = new Set();
  for (const { key, url: data } of shots) {
    const png = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    const webp = await sharp(png).webp({ quality: 90, alphaQuality: 95 }).toBuffer({ resolveWithObject: true });
    // Named after its contents, so the site can tell browsers to keep it forever.
    const name = `${key}.${createHash('sha1').update(webp.data).digest('hex').slice(0, 10)}.webp`;
    await fs.writeFile(path.join(OUT, name), webp.data);
    keep.add(name);
    manifest[key] = { src: `/portraits/${name}`, w: webp.info.width, h: webp.info.height };
    console.log(`${key}  ${Math.round(webp.data.length / 1024)} KB`);
  }
  for (const name of await fs.readdir(OUT)) if (!keep.has(name)) await fs.rm(path.join(OUT, name));
  await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
} finally {
  await browser?.close();
  server.kill();
}
