import { embeddedJpegs } from './raw-preview';

/**
 * Gets a photo ready to send, in the browser, before any of it leaves the device.
 *
 * Phone photos carry the exact coordinates of where they were taken. Redrawing the picture
 * onto a canvas keeps only the picture: the copy that is uploaded has no metadata at all. The
 * one thing worth keeping, when it was taken, is read out first and sent alongside.
 */

/** Longest side of what is sent. The site's largest size is 1600, so this leaves a little to spare. */
const LONG_EDGE = 2048;
/** Comfortably under what one request to the site may carry. */
const BUDGET = 3_500_000;

export interface Shrunk {
  blob: Blob;
  /** Wall-clock time it was taken, "2024-06-01T18:22:10". */
  date: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const wallClock = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/** "2024:06:01 18:22:10", as cameras write it, to "2024-06-01T18:22:10". */
function tidy(raw: unknown): string | null {
  const m = String(raw ?? '').match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
}

/** When the shutter clicked, according to the photo itself. */
async function takenAt(file: File): Promise<string | null> {
  try {
    const { default: exifr } = await import('exifr');
    const exif = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false });
    return tidy(exif?.DateTimeOriginal ?? exif?.CreateDate);
  } catch {
    return null;
  }
}

interface Opened {
  image: HTMLImageElement;
  done: () => void;
  /** How it must be turned to be upright, in the TIFF numbering. 1 when the browser has seen to it. */
  turn: number;
  /** When it was taken, where opening the file was what found that out. */
  taken?: string | null;
}

async function decode(blob: Blob): Promise<Omit<Opened, 'turn'>> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { image, done: () => URL.revokeObjectURL(url) };
}

/** Anything smaller than this inside a RAW file is a thumbnail, not a picture worth publishing. */
const SMALLEST_PREVIEW = 640;

async function open(file: File): Promise<Opened> {
  try {
    return { ...(await decode(file)), turn: 1 };
  } catch {
    /* not something the browser opens by itself */
  }

  // A camera RAW file (an iPhone's ProRAW .dng): use the picture the camera put inside it.
  const raw = await embeddedJpegs(file).catch(() => null);
  if (raw) {
    for (const jpeg of raw.jpegs) {
      let opened;
      try {
        opened = await decode(jpeg);
      } catch {
        // Sensor data that looks like a JPEG from the outside. Try the next one.
        continue;
      }
      if (Math.max(opened.image.naturalWidth, opened.image.naturalHeight) < SMALLEST_PREVIEW) {
        opened.done();
        break;
      }
      // If the picture says for itself which way up it goes, the browser has already turned it.
      // Otherwise the RAW file's own note applies.
      const { default: exifr } = await import('exifr');
      const own = await exifr.orientation(jpeg).catch(() => undefined);
      return { ...opened, turn: own ? 1 : raw.orientation, taken: tidy(raw.taken) };
    }
    throw new Error('This RAW file has no picture inside it that a browser can open.');
  }

  // iPhones save HEIC, which Safari can open but most other browsers cannot. The converter is
  // large, so it is only fetched for someone who actually needs it.
  const { heicTo, isHeic } = await import('heic-to/next');
  if (!(await isHeic(file))) throw new Error('This file is not a photo the browser can open.');
  return { ...(await decode(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }))), turn: 1 };
}

/** The canvas transform that stands a picture upright, for each way a camera can have been held. */
const upright = (turn: number, w: number, h: number): [number, number, number, number, number, number] | null =>
  turn === 2
    ? [-1, 0, 0, 1, w, 0]
    : turn === 3
      ? [-1, 0, 0, -1, w, h]
      : turn === 4
        ? [1, 0, 0, -1, 0, h]
        : turn === 5
          ? [0, 1, 1, 0, 0, 0]
          : turn === 6
            ? [0, 1, -1, 0, h, 0]
            : turn === 7
              ? [0, -1, -1, 0, h, w]
              : turn === 8
                ? [0, -1, 1, 0, 0, w]
                : null;

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not shrink this photo.'))), 'image/jpeg', quality),
  );

export async function shrink(file: File): Promise<Shrunk> {
  const [read, { image, done, turn, taken: found }] = await Promise.all([takenAt(file), open(file)]);
  const taken = read ?? found;
  try {
    const scale = Math.min(1, LONG_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const w = Math.max(1, Math.round(image.naturalWidth * scale));
    const h = Math.max(1, Math.round(image.naturalHeight * scale));
    // A quarter turn swaps width and height.
    const sideways = turn >= 5 && turn <= 8;
    const canvas = document.createElement('canvas');
    canvas.width = sideways ? h : w;
    canvas.height = sideways ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not shrink this photo.');
    // White behind anything see-through, since the copy that is sent cannot be.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    const stand = upright(turn, w, h);
    if (stand) ctx.transform(...stand);
    ctx.drawImage(image, 0, 0, w, h);

    let blob = await toJpeg(canvas, 0.9);
    for (const quality of [0.8, 0.7]) {
      if (blob.size <= BUDGET) break;
      blob = await toJpeg(canvas, quality);
    }
    // A photo with no date inside it (a screenshot, one passed along in a chat) gets the file's own.
    return { blob, date: taken ?? wallClock(new Date(file.lastModified || Date.now())) };
  } finally {
    done();
  }
}
