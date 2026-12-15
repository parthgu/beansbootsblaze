import 'server-only';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BlobNotFoundError, del, head, list, put } from '@vercel/blob';
import { unstable_cache } from 'next/cache';
import sharp from 'sharp';
import type { DogId } from '../data/dogs';
import { SIZES, type Photo, type PhotoRecord } from '../data/photos';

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

interface Shelf {
  all(): Promise<Photo[]>;
  has(name: string): Promise<boolean>;
  put(name: string, body: Buffer, type: string): Promise<void>;
  remove(names: string[]): Promise<void>;
}

const blobShelf: Shelf = {
  async all() {
    const records: { url: string }[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: `${FOLDER}/`, cursor, limit: 1000 });
      records.push(...page.blobs.filter((blob) => blob.pathname.endsWith('.json')));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);

    const photos: Photo[] = [];
    // A dozen at a time. This whole list is remembered until a photo is added or taken down,
    // so the records are read fresh each time rather than remembered a second time here.
    for (let i = 0; i < records.length; i += 12) {
      const batch = await Promise.all(
        records.slice(i, i + 12).map(async ({ url }) => {
          const response = await fetch(url, { cache: 'no-store' });
          // Taken down between the listing and now.
          if (response.status === 404) return null;
          if (!response.ok) throw new Error(`Could not read ${url}: ${response.status}`);
          return { ...((await response.json()) as PhotoRecord), url: url.slice(0, -'.json'.length) };
        }),
      );
      photos.push(...batch.filter((photo) => photo !== null));
    }
    return photos;
  },
  async has(name) {
    try {
      await head(`${FOLDER}/${name}`);
      return true;
    } catch (error) {
      if (error instanceof BlobNotFoundError) return false;
      throw error;
    }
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
  async all() {
    const names = await fs.readdir(LOCAL).catch(() => [] as string[]);
    return Promise.all(
      names
        .filter((name) => name.endsWith('.json'))
        .map(async (name) => ({
          ...(JSON.parse(await fs.readFile(path.join(LOCAL, name), 'utf8')) as PhotoRecord),
          url: `/${FOLDER}/${name.slice(0, -'.json'.length)}`,
        })),
    );
  },
  has: (name) =>
    fs.access(path.join(LOCAL, name)).then(
      () => true,
      () => false,
    ),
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
export const getPhotos = unstable_cache(async (): Promise<Photo[]> => (await shelf().all()).sort(newestFirst), ['photos'], {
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

  if (await store.has(`${id}.${v}.json`)) {
    const record = (await store.all()).find((photo) => photo.id === id);
    if (record) {
      const { url: _url, ...rest } = record;
      return { record: rest, fresh: false };
    }
  }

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
  const photo = (await store.all()).find((p) => p.id === id);
  if (!photo) return false;
  const stem = `${photo.id}.${photo.v}`;
  // The record first, so a half-finished removal never leaves a photo with missing pictures.
  await store.remove([`${stem}.json`]);
  await store.remove(SIZES.map((size) => `${stem}-${size}.webp`));
  return true;
}
