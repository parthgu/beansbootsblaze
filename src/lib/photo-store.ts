import 'server-only';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { del, list, put } from '@vercel/blob';
import { unstable_cache } from 'next/cache';
import sharp from 'sharp';
import type { DogId } from '../data/dogs';
import { SIZES, type Photo, type PhotoRecord } from '../data/photos';
import { RECORD, everyPhoto, type Shelf } from './photo-index';

/**
 * Where the photos live.
 *
 * Every photo is four files side by side, named after its contents:
 *
 *   photos/<id>.<v>-400.webp, -800.webp, -1600.webp   the picture, all metadata stripped
 *   photos/<id>.<v>.json                              what the gallery knows about it
 *
 * Nothing is ever edited in place: adding a photo writes four new files and taking one down
 * deletes them, so two people uploading at once cannot tread on each other, and a file can be
 * cached for ever because its name changes whenever its contents do.
 *
 * One more file, photos/index.<hash>, is a copy of every record in one place, so that listing
 * the whole collection is two requests and not one for each photo. See photo-index.ts.
 *
 * On Vercel the files are in a Blob store. On your own machine, with no store connected, they
 * are in public/photos/ (git-ignored), so the site runs and uploads can be tried out without
 * touching the real photos.
 */

/** The label the gallery pages are cached under. Uploading or removing a photo clears it. */
export const PHOTOS_TAG = 'photos';

const FOLDER = 'photos';
const ONE_YEAR = 365 * 24 * 60 * 60;
/** The size whose dimensions are written down. */
const MAIN = 800;

const blobShelf: Shelf = {
  async list(prefix = '') {
    const found: { name: string; url: string }[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: `${FOLDER}/${prefix}`, cursor, limit: 1000 });
      found.push(...page.blobs.map((blob) => ({ name: blob.pathname.slice(FOLDER.length + 1), url: blob.url })));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return found;
  },
  async read({ url }) {
    // Everything read here is remembered until a photo is added or taken down (see getPhotos),
    // so it is read fresh each time rather than remembered a second time.
    const response = await fetch(url, { cache: 'no-store' });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Could not read ${url}: ${response.status}`);
    return response.text();
  },
  async put(name, body, type) {
    await put(`${FOLDER}/${name}`, body, { access: 'public', contentType: type, cacheControlMaxAge: ONE_YEAR, allowOverwrite: true });
  },
  async remove(names) {
    await del(names.map((name) => `${FOLDER}/${name}`));
  },
};

const LOCAL = path.join(process.cwd(), 'public', FOLDER);

const localShelf: Shelf = {
  async list(prefix = '') {
    const names = await fs.readdir(LOCAL).catch(() => [] as string[]);
    return names.filter((name) => name.startsWith(prefix)).map((name) => ({ name, url: `/${FOLDER}/${name}` }));
  },
  read: ({ name }) =>
    fs.readFile(path.join(LOCAL, name), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    }),
  async put(name, body) {
    await fs.mkdir(LOCAL, { recursive: true });
    await fs.writeFile(path.join(LOCAL, name), body);
  },
  async remove(names) {
    await Promise.all(names.map((name) => fs.rm(path.join(LOCAL, name), { force: true })));
  },
};

function shelf(): Shelf {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return blobShelf;
  // A deployment with nowhere to keep photos should fail loudly, not publish an empty gallery.
  if (process.env.VERCEL) throw new Error('No Blob store is connected to this project, so there is nowhere to read photos from.');
  return localShelf;
}

/** Newest first; photos with no date go last, in a stable order. */
const newestFirst = (a: Photo, b: Photo) =>
  a.date && b.date ? b.date.localeCompare(a.date) || a.id.localeCompare(b.id) : a.date ? -1 : b.date ? 1 : a.id.localeCompare(b.id);

/**
 * Every photo, newest first. Remembered until a photo is added or taken down, so the gallery
 * pages are still built once and served as plain files.
 */
export const getPhotos = unstable_cache(async (): Promise<Photo[]> => (await everyPhoto(shelf())).sort(newestFirst), ['photos'], {
  tags: [PHOTOS_TAG],
});

export class NotAPhoto extends Error {}

const hex = ({ r, g, b }: { r: number; g: number; b: number }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/**
 * Publishes one picture: three sizes with every scrap of metadata removed (phones write the
 * exact coordinates into each photo), and the record the gallery reads.
 *
 * `fresh` is false when this exact picture was already there, in which case nothing is changed.
 */
export async function addPhoto(file: Buffer, about: { dogs: DogId[]; date: string | null }): Promise<{ record: PhotoRecord; fresh: boolean }> {
  const digest = createHash('sha1').update(file).digest('hex');
  const id = digest.slice(0, 10);
  const v = digest.slice(10, 18);
  const store = shelf();

  const [already] = await store.list(`${id}.${v}.json`);
  const said = already && (await store.read(already));
  if (said) return { record: JSON.parse(said) as PhotoRecord, fresh: false };

  const sized = new Map<number, Buffer>();
  try {
    const { format } = await sharp(file, { limitInputPixels: 50_000_000 }).metadata();
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new NotAPhoto();
    for (const width of SIZES) {
      // sharp drops EXIF (including GPS) unless asked to keep it, which is exactly what we want.
      const out = await sharp(file, { limitInputPixels: 50_000_000 })
        .rotate()
        .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: width > 1000 ? 82 : 78 })
        .toBuffer();
      sized.set(width, out);
    }
  } catch {
    throw new NotAPhoto('That file could not be opened as a photo.');
  }

  const main = sized.get(MAIN)!;
  const { width: w, height: h } = await sharp(main).metadata();
  const { dominant } = await sharp(main).stats();
  const record: PhotoRecord = { id, v, w, h, color: hex(dominant), date: about.date, dogs: about.dogs, place: null, lat: null, lng: null, caption: null };

  // The pictures first and the record last: a photo only appears once all of it is there.
  await Promise.all([...sized].map(([width, body]) => store.put(`${id}.${v}-${width}.webp`, body, 'image/webp')));
  await store.put(`${id}.${v}.json`, Buffer.from(JSON.stringify(record)), 'application/json');
  return { record, fresh: true };
}

/** Takes a photo down for good. False if there was no such photo. */
export async function removePhoto(id: string): Promise<boolean> {
  const store = shelf();
  // Its files are the ones whose names begin with its id: the record and each size of the picture.
  const files = (await store.list(`${id}.`)).map((file) => file.name);
  const record = files.find((name) => RECORD.test(name));
  if (!record) return false;
  // The record first, so a half-finished removal never leaves a photo with missing pictures.
  await store.remove([record]);
  const pictures = files.filter((name) => name !== record);
  if (pictures.length) await store.remove(pictures);
  return true;
}
