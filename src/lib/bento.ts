/**
 * Lays photos out as bentos: blocks of tiles in mixed sizes that lock together into a
 * rectangle with nothing left over.
 *
 * Each block comes from a hand-drawn template, a small grid with every cell covered once.
 * The packer walks the photos in order, picks a template that the remaining count can
 * still finish cleanly, and gives wide tiles to the landscape photos. Nothing in here is
 * random at run time: every choice is seeded from the photo ids, so the same photos
 * always produce the same page.
 */

export interface Sized {
  id: string;
  w: number;
  h: number;
}

/** [column, row, width, height] in grid cells, counted from zero. */
type Slot = readonly [number, number, number, number];

interface Template {
  name: string;
  cols: number;
  rows: number;
  slots: readonly Slot[];
  /** Has one tile big enough to lead a page. */
  hero?: boolean;
  /** Only good for finishing off, when just this many photos are left. */
  closer?: boolean;
}

export interface Tile<P> {
  photo: P;
  col: number;
  row: number;
  w: number;
  h: number;
  /** How much of the block's width the tile takes, 0..1. */
  share: number;
}

export interface Block<P> {
  key: string;
  cols: number;
  rows: number;
  tiles: Tile<P>[];
  /** Width over height, when it is not simply cols / rows. */
  ratio?: number;
  /** Widest this block should grow, in rem. Only set when a few photos stand alone. */
  maxWidth?: number;
}

export type Segment<P> = { kind: 'bento'; blocks: Block<P>[] } | { kind: 'band'; blocks: Block<P>[] };

// ---------- Seeding ----------

/** FNV-1a. Small, fast, and spreads short ids well. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A shuffled copy that is the same every time: each photo keeps its own place in line. */
export function shuffled<P extends Sized>(photos: readonly P[], salt = 'woof'): P[] {
  return photos
    .map((photo) => ({ photo, rank: hash(salt + photo.id) }))
    .sort((a, b) => a.rank - b.rank || (a.photo.id < b.photo.id ? -1 : 1))
    .map((x) => x.photo);
}

const isWide = (p: Sized) => p.w / p.h > 1.15;
const wideSlots = (t: Template) => t.slots.filter(([, , w, h]) => w / h > 1.25).length;

// ---------- Templates ----------

/** Six columns across, for anything wider than a phone. */
const WIDE: Template[] = [
  { name: 'a', cols: 6, rows: 4, hero: true, slots: [[0, 0, 3, 4], [3, 0, 1, 2], [4, 0, 2, 2], [3, 2, 2, 2], [5, 2, 1, 2]] },
  { name: 'b', cols: 6, rows: 3, slots: [[0, 0, 2, 3], [2, 0, 2, 2], [4, 0, 2, 3], [2, 2, 1, 1], [3, 2, 1, 1]] },
  { name: 'c', cols: 6, rows: 3, slots: [[0, 0, 2, 2], [2, 0, 2, 3], [4, 0, 1, 2], [5, 0, 1, 2], [0, 2, 1, 1], [1, 2, 1, 1], [4, 2, 1, 1], [5, 2, 1, 1]] },
  { name: 'd', cols: 6, rows: 4, hero: true, slots: [[0, 0, 2, 3], [2, 0, 1, 2], [3, 0, 3, 4], [2, 2, 1, 2], [0, 3, 1, 1], [1, 3, 1, 1]] },
  { name: 'e', cols: 6, rows: 4, hero: true, slots: [[0, 0, 1, 2], [1, 0, 3, 4], [4, 0, 2, 2], [0, 2, 1, 2], [4, 2, 1, 2], [5, 2, 1, 2]] },
  { name: 'f', cols: 6, rows: 3, slots: [[0, 0, 2, 3], [2, 0, 1, 1], [3, 0, 1, 1], [4, 0, 2, 2], [2, 1, 2, 2], [4, 2, 1, 1], [5, 2, 1, 1]] },
  { name: 'g', cols: 7, rows: 4, closer: true, slots: [[0, 0, 3, 4], [3, 0, 2, 4], [5, 0, 2, 2], [5, 2, 2, 2]] },
  { name: 'h', cols: 7, rows: 3, closer: true, slots: [[0, 0, 3, 3], [3, 0, 2, 3], [5, 0, 2, 3]] },
  // With a landscape photo to lay on its side.
  { name: 'la', cols: 6, rows: 4, hero: true, slots: [[0, 0, 3, 4], [3, 0, 3, 2], [3, 2, 1, 2], [4, 2, 2, 2]] },
  { name: 'lb', cols: 6, rows: 3, slots: [[0, 0, 2, 3], [2, 0, 2, 1], [4, 0, 2, 3], [2, 1, 2, 2]] },
  { name: 'lc', cols: 6, rows: 4, hero: true, slots: [[0, 0, 4, 3], [4, 0, 2, 2], [4, 2, 2, 2], [0, 3, 1, 1], [1, 3, 1, 1], [2, 3, 1, 1], [3, 3, 1, 1]] },
  { name: 'ld', cols: 6, rows: 3, slots: [[0, 0, 3, 2], [3, 0, 2, 3], [5, 0, 1, 2], [0, 2, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1], [5, 2, 1, 1]] },
];

/** Three or four columns, for phones. */
const NARROW: Template[] = [
  { name: 'pa', cols: 3, rows: 3, hero: true, slots: [[0, 0, 2, 3], [2, 0, 1, 2], [2, 2, 1, 1]] },
  { name: 'pb', cols: 4, rows: 5, slots: [[0, 0, 2, 3], [2, 0, 2, 2], [2, 2, 2, 3], [0, 3, 2, 2]] },
  { name: 'pc', cols: 3, rows: 4, slots: [[0, 0, 1, 2], [1, 0, 2, 2], [0, 2, 2, 2], [2, 2, 1, 2]] },
  { name: 'pd', cols: 3, rows: 5, hero: true, slots: [[0, 0, 2, 3], [2, 0, 1, 2], [2, 2, 1, 1], [0, 3, 1, 2], [1, 3, 2, 2]] },
  { name: 'pe', cols: 4, rows: 4, slots: [[0, 0, 2, 3], [2, 0, 2, 2], [2, 2, 1, 2], [3, 2, 1, 2], [0, 3, 1, 1], [1, 3, 1, 1]] },
  { name: 'pf', cols: 4, rows: 5, slots: [[0, 0, 2, 2], [2, 0, 2, 3], [0, 2, 1, 2], [1, 2, 1, 2], [2, 3, 2, 2], [0, 4, 1, 1], [1, 4, 1, 1]] },
  { name: 'pg', cols: 4, rows: 5, hero: true, slots: [[0, 0, 3, 4], [3, 0, 1, 2], [3, 2, 1, 2], [0, 4, 1, 1], [1, 4, 1, 1], [2, 4, 1, 1], [3, 4, 1, 1]] },
  { name: 'pla', cols: 3, rows: 4, hero: true, slots: [[0, 0, 3, 2], [0, 2, 1, 2], [1, 2, 2, 2]] },
  { name: 'plb', cols: 4, rows: 6, hero: true, slots: [[0, 0, 4, 3], [0, 3, 2, 3], [2, 3, 1, 1], [3, 3, 1, 1], [2, 4, 2, 2]] },
];

/** The sideways band is three rows tall and as long as it needs to be. */
const BAND: Template[] = [
  { name: 'tall', cols: 2, rows: 3, slots: [[0, 0, 2, 3]] },
  { name: 'big', cols: 3, rows: 3, slots: [[0, 0, 3, 3]] },
  { name: 'stack', cols: 2, rows: 3, slots: [[0, 0, 2, 2], [0, 2, 1, 1], [1, 2, 1, 1]] },
  { name: 'stack2', cols: 2, rows: 3, slots: [[0, 0, 1, 1], [1, 0, 1, 1], [0, 1, 2, 2]] },
  { name: 'pair', cols: 1, rows: 3, slots: [[0, 0, 1, 2], [0, 2, 1, 1]] },
  { name: 'pair2', cols: 1, rows: 3, slots: [[0, 0, 1, 1], [0, 1, 1, 2]] },
  { name: 'wide', cols: 4, rows: 3, slots: [[0, 0, 4, 3]] },
  { name: 'wide2', cols: 2, rows: 3, slots: [[0, 0, 2, 1], [0, 1, 2, 2]] },
];

// ---------- Filling a template ----------

function fill<P extends Sized>(t: Template, photos: P[], key: string): Block<P> {
  // Landscape photos take the widest tiles; the rest keep their order.
  const order = t.slots.map((_, i) => i).sort((a, b) => t.slots[b][2] / t.slots[b][3] - t.slots[a][2] / t.slots[a][3] || a - b);
  const placed = new Array<P | undefined>(t.slots.length);
  const wide = photos.filter(isWide);
  const rest = photos.filter((p) => !isWide(p));
  wide.forEach((p, i) => (placed[order[i]] = p));
  let next = 0;
  for (let i = 0; i < placed.length; i++) if (!placed[i]) placed[i] = rest[next++];

  return {
    key,
    cols: t.cols,
    rows: t.rows,
    tiles: t.slots.map(([col, row, w, h], i) => ({ photo: placed[i]!, col, row, w, h, share: w / t.cols })),
  };
}

/** One, two or three photos on their own: sized to suit, and not stretched across the page. */
function few<P extends Sized>(photos: P[], narrow: boolean): Block<P>[] {
  const key = `few-${photos.map((p) => p.id).join('-')}`;
  if (photos.length === 1) {
    const [p] = photos;
    return [{ key, cols: 1, rows: 1, ratio: p.w / p.h, maxWidth: isWide(p) ? 44 : 28, tiles: [{ photo: p, col: 0, row: 0, w: 1, h: 1, share: 1 }] }];
  }
  if (photos.length === 2) {
    const wides = photos.filter(isWide).length;
    const t: Template =
      wides === 2
        ? { name: 'two-wide', cols: 8, rows: 3, slots: [[0, 0, 5, 3], [5, 0, 3, 3]] }
        : wides === 1
          ? { name: 'two-mixed', cols: 7, rows: 3, slots: [[0, 0, 4, 3], [4, 0, 3, 3]] }
          : { name: 'two-tall', cols: 7, rows: 5, slots: [[0, 0, 4, 5], [4, 0, 3, 5]] };
    return [{ ...fill(t, photos, key), maxWidth: wides ? 60 : 44 }];
  }
  if (narrow) return [fill(NARROW[0], photos, key)];
  return [{ ...fill({ name: 'three', cols: 5, rows: 4, slots: [[0, 0, 3, 4], [3, 0, 2, 2], [3, 2, 2, 2]] }, photos, key), maxWidth: 46 }];
}

interface PackOptions {
  narrow: boolean;
  /** Stop after one block, and make it one with a big tile. */
  lead?: boolean;
}

/** Packs photos into blocks. Returns the blocks and how many photos they used. */
function pack<P extends Sized>(photos: P[], { narrow, lead }: PackOptions): { blocks: Block<P>[]; used: number } {
  const set = narrow ? NARROW : WIDE;
  const blocks: Block<P>[] = [];
  let at = 0;
  let last = '';

  while (at < photos.length) {
    const left = photos.length - at;
    const fits = set.filter((t) => {
      const n = t.slots.length;
      if (n > left) return false;
      // Never strand one or two photos at the end.
      if (!lead && left - n !== 0 && left - n < 3) return false;
      if (lead && !t.hero) return false;
      return photos.slice(at, at + n).filter(isWide).length >= wideSlots(t);
    });
    if (!fits.length) break;

    // A landscape photo deserves a wide tile, so those templates go first when they fit.
    // Closers only when nothing else will finish the job.
    const score = (t: Template) => (wideSlots(t) ? 2 : 0) + (t.closer && t.slots.length !== left ? -1 : 0) + (t.name === last ? -0.5 : 0);
    const best = Math.max(...fits.map(score));
    const pool = fits.filter((t) => score(t) === best);
    const t = pool[hash(photos[at].id + left) % pool.length];

    blocks.push(fill(t, photos.slice(at, at + t.slots.length), `${t.name}-${photos[at].id}`));
    at += t.slots.length;
    last = t.name;
    if (lead) break;
  }
  return { blocks, used: at };
}

/** The sideways band: a run of three-row blocks, laid end to end. */
function band<P extends Sized>(photos: P[]): Block<P>[] {
  const blocks: Block<P>[] = [];
  let at = 0;
  let units = 0;
  let last = '';
  // Keep one lap from being too short; with few photos, give each a tile of its own.
  const want = 8;

  while (at < photos.length) {
    const left = photos.length - at;
    const sparse = (want - units) / left >= 1.25;
    const firstWide = isWide(photos[at]) ? 1 : 0;
    const fits = BAND.filter((t) => {
      const n = t.slots.length;
      if (n > left || t.name === last) return false;
      if (sparse && n > 1) return false;
      // Wide tiles for landscape photos, and only for them.
      return photos.slice(at, at + n).filter(isWide).length === wideSlots(t);
    });
    const pool = fits.length ? fits : BAND.filter((t) => t.slots.length === 1 && wideSlots(t) === firstWide);
    const t = pool[hash(photos[at].id + left + 'band') % pool.length];
    blocks.push(fill(t, photos.slice(at, at + t.slots.length), `${t.name}-${photos[at].id}`));
    at += t.slots.length;
    units += t.cols;
    last = t.name;
  }
  return blocks;
}

/**
 * The whole page: a bento, then a sideways band, then more bento, and so on for as long
 * as there are photos. With only a handful the band is dropped: going round and round the
 * same few photos is no fun.
 */
export function layout<P extends Sized>(photos: P[], narrow: boolean): Segment<P>[] {
  const n = photos.length;
  if (n === 0) return [];
  if (n <= 3) return [{ kind: 'bento', blocks: few(photos, narrow) }];
  if (n < 11) return [{ kind: 'bento', blocks: pack(photos, { narrow }).blocks }];

  const BAND_MIN = 6;
  const segments: Segment<P>[] = [];
  let at = 0;
  const take = (count: number) => photos.slice(at, (at += count));

  // Open with one block that has a big photo in it.
  const room = n < 16 ? n - BAND_MIN : n - BAND_MIN - 3;
  const top = pack(photos.slice(0, Math.min(room, 8)), { narrow, lead: true });
  segments.push({ kind: 'bento', blocks: top.blocks });
  at = top.used;

  if (n < 16) {
    segments.push({ kind: 'band', blocks: band(take(n - at)) });
    return segments;
  }

  for (let round = 0; at < n; round++) {
    const left = n - at;
    const bandSize = n < 20 ? BAND_MIN : n < 40 ? 8 : 10;
    const bentoSize = 11 + (hash(photos[at].id + 'chunk') % 5);
    if (round === 0) {
      segments.push({ kind: 'band', blocks: band(take(Math.min(bandSize, left - 3))) });
    } else if (left < bentoSize + bandSize + 3) {
      segments.push({ kind: 'bento', blocks: pack(take(left), { narrow }).blocks });
    } else {
      segments.push({ kind: 'bento', blocks: pack(take(bentoSize), { narrow }).blocks });
      segments.push({ kind: 'band', blocks: band(take(bandSize)) });
    }
  }
  return segments;
}

/** Every photo in the order it appears on the page. */
export const inOrder = <P>(segments: Segment<P>[]): P[] => segments.flatMap((s) => s.blocks.flatMap((b) => b.tiles.map((t) => t.photo)));
