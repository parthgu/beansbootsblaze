import { createHash } from 'node:crypto';
import type { Photo, PhotoRecord } from '../data/photos';

/**
 * Reading every photo's record without opening every photo's record.
 *
 * Each photo has a small file of its own saying what the gallery knows about it. That is
 * what makes adding and removing safe (see photo-store.ts), but reading a thousand of them
 * one by one takes a long time. So beside them is kept one more file, the index: every
 * record, copied into one place.
 *
 * The index is only ever a copy. What photos there are is decided by which record files are
 * on the shelf, which one listing says. A record the index does not have yet is read the
 * slow way, one it should no longer have is dropped, and whenever either happens a fresh
 * index is written. So an index that is out of date, missing or lost to two writers at
 * once costs a little time and nothing else.
 *
 * Like every other file it is named after its contents and never edited in place:
 * index.<hash>, with no ".json" on the end, so that nothing mistakes it for a photo's record.
 */

export interface Listed {
  name: string;
  /** Where the file is served from. */
  url: string;
}

export interface Shelf {
  /** The files whose names begin with `prefix` (every file, without one). */
  list(prefix?: string): Promise<Listed[]>;
  /** What a file says, or null if it has gone since it was listed. */
  read(file: Listed): Promise<string | null>;
  put(name: string, body: Buffer, type: string): Promise<void>;
  remove(names: string[]): Promise<void>;
}

/** A photo's record: <id>.<v>.json */
export const RECORD = /^[0-9a-f]{10}\.[0-9a-f]{8}\.json$/;
const INDEX = /^index\.[0-9a-f]{12}$/;
const JSON_ENDING = '.json'.length;

/** How many records are read at once, when they have to be read one by one. */
const AT_ONCE = 12;

const stemOf = (record: PhotoRecord) => `${record.id}.${record.v}`;

/** Every photo on the shelf, in no particular order. */
export async function everyPhoto(shelf: Shelf): Promise<Photo[]> {
  const files = await shelf.list();
  const records = files.filter((file) => RECORD.test(file.name));
  const indexes = files.filter((file) => INDEX.test(file.name));

  // What is already written down. There is one index, bar the moment after two were written at once.
  const known = new Map<string, PhotoRecord>();
  for (const index of indexes) {
    try {
      const said = await shelf.read(index);
      if (said) for (const record of JSON.parse(said) as PhotoRecord[]) known.set(stemOf(record), record);
    } catch (error) {
      console.warn(`Could not read the photo index ${index.name}, so it is being rebuilt.`, error);
    }
  }

  const photos: Photo[] = [];
  const unread: Listed[] = [];
  for (const file of records) {
    const record = known.get(file.name.slice(0, -JSON_ENDING));
    if (record) photos.push({ ...record, url: file.url.slice(0, -JSON_ENDING) });
    else unread.push(file);
  }

  for (let i = 0; i < unread.length; i += AT_ONCE) {
    const batch = await Promise.all(
      unread.slice(i, i + AT_ONCE).map(async (file) => {
        const said = await shelf.read(file);
        // Taken down between the listing and now.
        return said === null ? null : { ...(JSON.parse(said) as PhotoRecord), url: file.url.slice(0, -JSON_ENDING) };
      }),
    );
    photos.push(...batch.filter((photo) => photo !== null));
  }

  // The index is right when it is the only one and says exactly what the listing does.
  // An empty shelf with no index is right as well: there is nothing to write down.
  const upToDate = indexes.length === 1 ? unread.length === 0 && known.size === records.length : indexes.length === 0 && records.length === 0;
  if (!upToDate) {
    try {
      await writeIndex(shelf, photos, indexes);
    } catch (error) {
      // The photos have been read all the same. The next reading will try again.
      console.warn('Could not write the photo index.', error);
    }
  }
  return photos;
}

async function writeIndex(shelf: Shelf, photos: Photo[], old: Listed[]) {
  // In a set order, so the same photos always make the same file with the same name.
  const body = JSON.stringify(
    photos
      .map(({ url: _url, ...record }) => record)
      .sort((a, b) => (stemOf(a) < stemOf(b) ? -1 : 1)),
  );
  const name = `index.${createHash('sha1').update(body).digest('hex').slice(0, 12)}`;
  await shelf.put(name, Buffer.from(body), 'application/json');
  const stale = old.filter((index) => index.name !== name).map((index) => index.name);
  if (stale.length) await shelf.remove(stale);
}
