import { DOG_BY_ID, type DogId } from './dogs';

export interface Photo {
  id: string;
  /** Changes whenever the picture itself does; part of the file name. */
  v: string;
  /** Where its files are kept, up to the size: add "-800.webp". Worked out when the list is read, never stored. */
  url: string;
  w: number;
  h: number;
  /** Dominant colour, shown while the image loads. */
  color: string;
  /** Wall-clock time it was taken, "2024-06-01T18:22:10", or null if the file did not say. */
  date: string | null;
  dogs: DogId[];
  place: string | null;
  lat: number | null;
  lng: number | null;
  caption: string | null;
}

/** What is written down for each photo: everything but where its files are. */
export type PhotoRecord = Omit<Photo, 'url'>;

/** 400 for small tiles and phones, 800 for most things, 1600 for the full-screen viewer. */
export const SIZES = [400, 800, 1600] as const;
export type PhotoSize = (typeof SIZES)[number];
export const src = (photo: Photo, size: PhotoSize) => `${photo.url}-${size}.webp`;

/** Every size up to `max`, for the browser to choose from. */
export const srcSet = (photo: Photo, max: PhotoSize = 1600) =>
  SIZES.filter((size) => size <= max)
    .map((size) => `${src(photo, size)} ${size}w`)
    .join(', ');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const year = (p: Photo) => (p.date ? p.date.slice(0, 4) : null);
export const monthName = (p: Photo) => (p.date ? MONTHS[+p.date.slice(5, 7) - 1] : null);

export function niceDate(p: Photo): string | null {
  if (!p.date) return null;
  return `${MONTHS[+p.date.slice(5, 7) - 1]} ${+p.date.slice(8, 10)}, ${p.date.slice(0, 4)}`;
}

export function season(p: Photo): string | null {
  if (!p.date) return null;
  const m = +p.date.slice(5, 7);
  return m <= 2 || m === 12 ? 'Winter' : m <= 5 ? 'Spring' : m <= 8 ? 'Summer' : 'Autumn';
}

/** "Beans, Boots & Blaze" */
export function names(p: Photo): string {
  const list = p.dogs.map((d) => DOG_BY_ID[d].name);
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} & ${list[list.length - 1]}`;
}

/** Alt text built from what we know, since nobody has described each photo by hand. */
export function alt(p: Photo): string {
  const who = names(p) || 'The dogs';
  const where = p.place ? ` at ${p.place}` : '';
  const when = niceDate(p) ? `, ${niceDate(p)}` : '';
  return p.caption ? `${who}: ${p.caption}` : `${who}${where}${when}`;
}

/** Photos taken on today's month and day in an earlier year. */
export function onThisDay(photos: Photo[], now = new Date()): Photo[] {
  const key = `-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T`;
  const thisYear = String(now.getFullYear());
  return photos.filter((p) => p.date?.includes(key) && !p.date.startsWith(thisYear));
}
