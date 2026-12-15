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

/** When the shutter clicked, according to the photo itself. */
async function takenAt(file: File): Promise<string | null> {
  try {
    const { default: exifr } = await import('exifr');
    const exif = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false });
    const raw = exif?.DateTimeOriginal ?? exif?.CreateDate;
    const m = String(raw ?? '').match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
  } catch {
    return null;
  }
}

async function decode(blob: Blob): Promise<{ image: HTMLImageElement; done: () => void }> {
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

async function open(file: File) {
  try {
    return await decode(file);
  } catch {
    // iPhones save HEIC, which Safari can open but most other browsers cannot. The converter is
    // large, so it is only fetched for someone who actually needs it.
    const { heicTo, isHeic } = await import('heic-to/next');
    if (!(await isHeic(file))) throw new Error('This file is not a photo the browser can open.');
    return decode(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }));
  }
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not shrink this photo.'))), 'image/jpeg', quality),
  );

export async function shrink(file: File): Promise<Shrunk> {
  const [taken, { image, done }] = await Promise.all([takenAt(file), open(file)]);
  try {
    const scale = Math.min(1, LONG_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not shrink this photo.');
    // White behind anything see-through, since the copy that is sent cannot be.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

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
