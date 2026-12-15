/**
 * Finds the ready-made picture inside a camera RAW file.
 *
 * An iPhone set to ProRAW saves .dng files, which no browser can open: they hold sensor data,
 * not a picture. But a DNG also carries one or more ordinary JPEGs, put there by the camera so
 * that other programs have something to show. This reads the file's table of contents (a DNG
 * is a TIFF file underneath) and returns the largest of them.
 *
 * Only the few kilobytes of tables are read, never the whole file, which can be 75 MB.
 */

export interface Embedded {
  /** The candidates, largest first. Not all of them need be pictures a browser can open. */
  jpegs: Blob[];
  /** How the picture must be turned to be upright, in the TIFF numbering (1 is upright, 6 is a quarter turn…). */
  orientation: number;
  /** When it was taken, as the camera wrote it ("2024:06:01 18:22:10"), if it did. */
  taken: string | null;
}

interface Entry {
  type: number;
  count: number;
  /** Where the four value bytes of the entry are, in the file. */
  at: number;
}

const SIZE_OF: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 6: 1, 7: 1, 8: 2, 9: 4, 13: 4 };

const WIDTH = 256;
const HEIGHT = 257;
const COMPRESSION = 259;
const PHOTOMETRIC = 262;
const STRIP_OFFSETS = 273;
const ORIENTATION = 274;
const STRIP_BYTES = 279;
const MODIFIED = 306;
const SUB_IFDS = 330;
const EXIF = 34665;
const TAKEN = 36867;
const DIGITIZED = 36868;
const JPEG_OFFSET = 513;
const JPEG_BYTES = 514;

export async function embeddedJpegs(file: Blob): Promise<Embedded | null> {
  const bytes = async (at: number, length: number) => new DataView(await file.slice(at, at + length).arrayBuffer());

  const head = await bytes(0, 8);
  if (head.byteLength < 8) return null;
  const mark = head.getUint16(0);
  if (mark !== 0x4949 && mark !== 0x4d4d) return null;
  const little = mark === 0x4949;
  if (head.getUint16(2, little) !== 42) return null;

  const directory = async (at: number): Promise<{ entries: Map<number, Entry>; next: number } | null> => {
    if (at < 8 || at + 2 > file.size) return null;
    const count = (await bytes(at, 2)).getUint16(0, little);
    const body = await bytes(at + 2, count * 12 + 4);
    if (body.byteLength < count * 12) return null;
    const entries = new Map<number, Entry>();
    for (let i = 0; i < count; i++) {
      entries.set(body.getUint16(i * 12, little), {
        type: body.getUint16(i * 12 + 2, little),
        count: body.getUint32(i * 12 + 4, little),
        at: at + 2 + i * 12 + 8,
      });
    }
    return { entries, next: body.byteLength >= count * 12 + 4 ? body.getUint32(count * 12, little) : 0 };
  };

  /** The numbers an entry holds. Long lists (the raw data's own tables) are of no interest here. */
  const numbers = async (entry: Entry | undefined): Promise<number[]> => {
    const size = entry && SIZE_OF[entry.type];
    if (!entry || !size || entry.count === 0 || entry.count > 16) return [];
    const total = size * entry.count;
    const where = total <= 4 ? entry.at : (await bytes(entry.at, 4)).getUint32(0, little);
    const view = await bytes(where, total);
    if (view.byteLength < total) return [];
    return Array.from({ length: entry.count }, (_, i) =>
      size === 1 ? view.getUint8(i) : size === 2 ? view.getUint16(i * 2, little) : view.getUint32(i * 4, little),
    );
  };

  /** The short piece of writing an entry holds, such as a date. */
  const text = async (entry: Entry | undefined): Promise<string | null> => {
    if (!entry || entry.type !== 2 || entry.count < 2 || entry.count > 64) return null;
    const where = entry.count <= 4 ? entry.at : (await bytes(entry.at, 4)).getUint32(0, little);
    const view = await bytes(where, entry.count);
    return String.fromCharCode(...new Uint8Array(view.buffer)).replace(/\0.*$/, '') || null;
  };

  const found: { area: number; at: number; length: number }[] = [];
  let orientation = 1;
  let taken: string | null = null;

  // The main list of images, and the lists hanging off each one. A real file has a handful.
  const queue: { at: number; depth: number }[] = [{ at: head.getUint32(4, little), depth: 0 }];
  const seen = new Set<number>();
  while (queue.length && seen.size < 40) {
    const { at, depth } = queue.shift()!;
    if (seen.has(at)) continue;
    seen.add(at);
    const dir = await directory(at);
    if (!dir) continue;
    const one = async (tag: number) => (await numbers(dir.entries.get(tag)))[0];

    if (seen.size === 1) {
      orientation = (await one(ORIENTATION)) || 1;
      const exif = await directory((await one(EXIF)) || 0);
      taken = (await text(exif?.entries.get(TAKEN))) ?? (await text(exif?.entries.get(DIGITIZED))) ?? (await text(dir.entries.get(MODIFIED)));
    }
    if (dir.next) queue.push({ at: dir.next, depth });
    if (depth < 3) for (const sub of await numbers(dir.entries.get(SUB_IFDS))) queue.push({ at: sub, depth: depth + 1 });

    const area = ((await one(WIDTH)) || 0) * ((await one(HEIGHT)) || 0);
    // The old way of tucking a JPEG into a TIFF: where it starts and how long it is.
    const [oldAt, oldLength] = [await one(JPEG_OFFSET), await one(JPEG_BYTES)];
    if (oldAt && oldLength) found.push({ area, at: oldAt, length: oldLength });

    // The newer way: an image stored as one JPEG-compressed strip. Sensor data is JPEG-compressed
    // too, but it says so (its "photometric" is one of the raw kinds) and comes in many pieces.
    const compression = await one(COMPRESSION);
    const photometric = await one(PHOTOMETRIC);
    const offsets = await numbers(dir.entries.get(STRIP_OFFSETS));
    const lengths = await numbers(dir.entries.get(STRIP_BYTES));
    const raw = photometric === 32803 || photometric === 34892 || photometric === 51177;
    if ((compression === 7 || compression === 6) && !raw && offsets.length === 1 && lengths.length === 1) {
      found.push({ area, at: offsets[0], length: lengths[0] });
    }
  }

  const jpegs: Blob[] = [];
  for (const { at, length } of found.sort((a, b) => b.area - a.area || b.length - a.length)) {
    if (at + length > file.size || length < 4) continue;
    // Every JPEG starts with the same two bytes.
    if ((await bytes(at, 2)).getUint16(0) !== 0xffd8) continue;
    jpegs.push(file.slice(at, at + length, 'image/jpeg'));
  }
  return jpegs.length ? { jpegs, orientation, taken } : null;
}
