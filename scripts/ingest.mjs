#!/usr/bin/env node
/**
 * Turns the originals in photos/ into what the site publishes.
 *
 *   photos/                      your originals, never committed (they carry exact GPS)
 *     beans/ boots/ blaze/       who is in the photo comes from the folder name
 *     beans+boots/  all/         …any mix of names works, "all" means all three
 *     places.json                optional, private: names for the places you go
 *   content/photos.json          optional, committed: captions, corrections and blurs per photo
 *
 *   -> public/photos/<id>.<version>-400.webp, -800.webp, -1600.webp   resized, all metadata stripped
 *   -> src/data/photos.json                          what the gallery reads
 *
 * Run with `npm run photos` after adding or removing photos.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import exifr from 'exifr';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'photos');
const OUT = path.join(ROOT, 'public', 'photos');
const MANIFEST = path.join(ROOT, 'src', 'data', 'photos.json');
const NOTES = path.join(ROOT, 'content', 'photos.json');
const PLACES = path.join(SRC, 'places.json');

const DOGS = ['beans', 'boots', 'blaze'];
// 400 for small tiles and phones, 800 for most things, 1600 for the full-screen viewer.
const SIZES = [400, 800, 1600];
/** The size whose dimensions go in the manifest. */
const MAIN = 800;
const IMAGE = /\.(jpe?g|png|webp|heic|heif|avif|tiff?)$/i;
const NEEDS_SIPS = /\.(heic|heif)$/i;

const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw new Error(`${path.relative(ROOT, file)} is not valid JSON: ${err.message}`);
  }
};

async function walk(dir) {
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full)));
    else if (IMAGE.test(entry.name)) found.push(full);
  }
  return found.sort();
}

/** "beans+boots/park" -> ["beans", "boots"]. */
function dogsFromPath(rel) {
  const words = path.dirname(rel).toLowerCase().split(/[^a-z]+/);
  if (words.includes('all') || words.includes('pack')) return [...DOGS];
  return DOGS.filter((dog) => words.includes(dog));
}

/** The moment the shutter clicked, as wall-clock time where it was taken: "2024-06-01T18:22:10". */
function takenAt(exif) {
  const raw = exif?.DateTimeOriginal ?? exif?.CreateDate;
  if (!raw) return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const p = (n) => String(n).padStart(2, '0');
    return `${raw.getFullYear()}-${p(raw.getMonth() + 1)}-${p(raw.getDate())}T${p(raw.getHours())}:${p(raw.getMinutes())}:${p(raw.getSeconds())}`;
  }
  const m = String(raw).match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
}

function km(aLat, aLng, bLat, bLng) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

async function main() {
  const files = await walk(SRC);
  const notes = await readJson(NOTES, {});
  const places = await readJson(PLACES, []);
  await fs.mkdir(OUT, { recursive: true });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bbb-photos-'));

  const photos = [];
  const keep = new Set();
  const unnamed = new Map();
  let encoded = 0;

  for (const file of files) {
    const rel = path.relative(SRC, file).split(path.sep).join('/');
    const note = notes[rel] ?? {};
    if (note.hide) continue;
    // `id` follows the photo's path, so it stays the same if you re-edit the picture.
    // `v` follows its contents and goes in the file name: if the picture changes, so does its
    // address, which is what lets the site tell browsers to keep each file forever.
    const id = createHash('sha1').update(rel).digest('hex').slice(0, 10);
    const v = createHash('sha1')
      .update(await fs.readFile(file))
      .update(JSON.stringify(note.blur ?? ''))
      .digest('hex')
      .slice(0, 8);
    const name = (width) => `${id}.${v}-${width}.webp`;

    let exif = null;
    try {
      exif = await exifr.parse(file, { reviveValues: false });
    } catch {
      /* no readable metadata: carry on without it */
    }

    // sharp cannot open iPhone HEIC files; macOS can convert them.
    let input = file;
    if (NEEDS_SIPS.test(file)) {
      input = path.join(tmp, `${id}.jpg`);
      try {
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', file, '--out', input], { stdio: 'ignore' });
      } catch {
        console.warn(`  skipped ${rel}: could not convert HEIC (needs macOS "sips")`);
        continue;
      }
    }

    // The upright picture, with anything listed under `blur` in content/photos.json smudged out
    // (a phone number on a tag, a house number). Each entry is [left, top, width, height] as
    // fractions of the picture. Done once, before resizing, so every size gets it.
    let ready = null;
    const prepared = async () => {
      if (ready) return ready;
      const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
      const { width: W, height: H } = upright.info;
      const patches = [];
      for (const [x, y, w, h] of note.blur ?? []) {
        // Smudge a slightly larger patch and fade it in at the edges, so it reads as a soft
        // blur rather than a box stuck on the photo.
        const pad = Math.round(Math.min(w * W, h * H) * 0.35);
        const box = {
          left: Math.max(0, Math.round(x * W) - pad),
          top: Math.max(0, Math.round(y * H) - pad),
          width: Math.min(W, Math.round(w * W) + pad * 2),
          height: Math.min(H, Math.round(h * H) + pad * 2),
        };
        const fade = Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}"><defs><filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${pad * 0.45}"/></filter></defs><rect x="${pad}" y="${pad}" width="${box.width - pad * 2}" height="${box.height - pad * 2}" rx="${pad}" fill="#fff" filter="url(#f)"/></svg>`,
        );
        const smudge = await sharp(upright.data)
          .extract(box)
          .blur(Math.max(8, Math.min(h * H, w * W) / 4))
          .ensureAlpha()
          .composite([{ input: fade, blend: 'dest-in' }])
          .png()
          .toBuffer();
        patches.push({ input: smudge, left: box.left, top: box.top });
      }
      ready = patches.length ? await sharp(upright.data).composite(patches).toBuffer() : upright.data;
      return ready;
    };

    const stat = await fs.stat(file);
    let size = null;
    try {
      for (const width of SIZES) {
        const out = path.join(OUT, name(width));
        keep.add(path.basename(out));
        const existing = await fs.stat(out).catch(() => null);
        if (existing && existing.mtimeMs >= stat.mtimeMs) continue;
        // sharp drops EXIF (including GPS) unless asked to keep it, which is exactly what we want.
        await sharp(await prepared())
          .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: width > 1000 ? 82 : 78 })
          .toFile(out);
        encoded++;
      }
      const meta = await sharp(path.join(OUT, name(MAIN))).metadata();
      const { dominant } = await sharp(path.join(OUT, name(MAIN))).stats();
      size = { w: meta.width, h: meta.height, color: hex(dominant) };
    } catch (err) {
      console.warn(`  skipped ${rel}: ${err.message}`);
      continue;
    }

    // Where: only ever publish a place you have named. Raw coordinates never leave this machine.
    let place = note.place ?? null;
    let lat = null;
    let lng = null;
    const gps = exif && typeof exif.latitude === 'number' && typeof exif.longitude === 'number' ? exif : null;
    if (gps) {
      const match = places
        .map((p) => ({ p, d: km(gps.latitude, gps.longitude, p.lat, p.lng) }))
        .filter(({ p, d }) => d <= (p.radiusKm ?? 2))
        .sort((a, b) => a.d - b.d)[0]?.p;
      if (match) {
        place ??= match.name;
        if (!match.private) {
          lat = match.lat;
          lng = match.lng;
        }
      } else if (!place) {
        const key = `${gps.latitude.toFixed(2)}, ${gps.longitude.toFixed(2)}`;
        unnamed.set(key, (unnamed.get(key) ?? 0) + 1);
      }
    }

    photos.push({
      id,
      v,
      ...size,
      date: note.date ?? takenAt(exif),
      dogs: note.dogs ?? dogsFromPath(rel),
      place,
      lat,
      lng,
      caption: note.caption ?? null,
    });
  }

  // Newest first; photos with no date go last, in a stable order.
  photos.sort((a, b) => (a.date && b.date ? b.date.localeCompare(a.date) : a.date ? -1 : b.date ? 1 : a.id.localeCompare(b.id)));

  for (const name of await fs.readdir(OUT)) {
    if (name.endsWith('.webp') && !keep.has(name)) await fs.rm(path.join(OUT, name));
  }
  await fs.writeFile(MANIFEST, JSON.stringify(photos, null, 2) + '\n');
  await fs.rm(tmp, { recursive: true, force: true });

  const dated = photos.filter((p) => p.date).length;
  const placed = photos.filter((p) => p.place).length;
  const untagged = photos.filter((p) => p.dogs.length === 0).length;
  console.log(`${photos.length} photos (${encoded} files written). ${dated} have a date, ${placed} have a place.`);
  if (untagged) console.log(`${untagged} are not in a beans/, boots/ or blaze/ folder, so nobody is tagged in them.`);
  if (unnamed.size) {
    console.log('\nPhotos taken at places you have not named yet (add them to photos/places.json):');
    for (const [key, count] of [...unnamed].sort((a, b) => b[1] - a[1])) console.log(`  ${key}  (${count})`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
