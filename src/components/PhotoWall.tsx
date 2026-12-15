'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DogId } from '../data/dogs';
import { alt, names, niceDate, src, srcSet, type Photo } from '../data/photos';
import { useNear } from '../lib/near';
import { Glyph } from './Glyph';

/** Who is in a photo, as their marks: a bean, a boot, a blaze. */
export function Who({ dogs }: { dogs: DogId[] }) {
  return (
    <span className="who" aria-hidden="true">
      {dogs.map((d) => (
        <i key={d}>
          <Glyph id={d} />
        </i>
      ))}
    </span>
  );
}

interface WallProps {
  photos: Photo[];
  /** Open the viewer on this photo, e.g. after "Fetch me one". */
  open?: string | null;
  onOpenChange?: (id: string | null) => void;
}

/** A wall of photos. Clicking one opens it large, with arrows to walk through the rest. */
export function PhotoWall({ photos, open, onOpenChange }: WallProps) {
  const [local, setLocal] = useState<string | null>(null);
  const current = open !== undefined ? open : local;
  const setCurrent = useCallback(
    (id: string | null) => {
      setLocal(id);
      onOpenChange?.(id);
    },
    [onOpenChange],
  );
  const index = current ? photos.findIndex((p) => p.id === current) : -1;

  return (
    <>
      <ul className="wall">
        {photos.map((photo, i) => (
          <Print key={photo.id} photo={photo} tilt={((i * 37) % 5) - 2} first={i < FIRST} onOpen={setCurrent} />
        ))}
      </ul>
      {index >= 0 && (
        <Viewer
          photo={photos[index]}
          count={photos.length}
          near={beside(photos, index)}
          onClose={() => setCurrent(null)}
          onStep={(by) => setCurrent(photos[(index + by + photos.length) % photos.length].id)}
        />
      )}
    </>
  );
}

/** How many prints are on the wall from the start. The rest wait until they are near the screen. */
const FIRST = 12;

/**
 * One print on the wall. It always takes up its place, at the photo's own shape, so the wall
 * never rearranges itself; the picture and its button are only there while it is near the screen.
 */
function Print({ photo, tilt, first, onOpen }: { photo: Photo; tilt: number; first: boolean; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const near = useNear(ref, first);

  return (
    <li ref={ref} style={{ '--tilt': `${tilt}deg` } as React.CSSProperties}>
      {near ? (
        <button type="button" className="wall-photo" onClick={() => onOpen(photo.id)}>
          <img
            src={src(photo, 800)}
            srcSet={srcSet(photo, 800)}
            sizes="(max-width: 480px) 50vw, (max-width: 900px) 34vw, 290px"
            alt={alt(photo)}
            width={photo.w}
            height={photo.h}
            loading="lazy"
            decoding="async"
            style={{ backgroundColor: photo.color }}
          />
          <Who dogs={photo.dogs} />
        </button>
      ) : (
        // The same frame, holding the photo's place in its colour.
        <span className="wall-photo" aria-hidden="true">
          <span className="wall-blank" style={{ aspectRatio: `${photo.w} / ${photo.h}`, backgroundColor: photo.color }} />
        </span>
      )}
    </li>
  );
}

/** The photos one step either side of the one at `index`, going round at the ends. */
export const beside = (photos: Photo[], index: number): Photo[] =>
  photos.length > 1 ? [photos[(index + 1) % photos.length], photos[(index - 1 + photos.length) % photos.length]] : [];

/**
 * A copy of a photo that the browser already has, to show while the big one is on its way:
 * whichever size its tile on the page was drawn with. Failing that the smallest, which is
 * quick to fetch.
 */
function standIn(photo: Photo): string {
  const stem = `${photo.url}-`;
  for (const img of document.images) if (img.complete && img.naturalWidth && img.currentSrc.includes(stem)) return img.currentSrc;
  return src(photo, 400);
}

interface ViewerProps {
  photo: Photo;
  count: number;
  /** The photos a step away. They are fetched ahead, so that stepping to one shows it at once. */
  near?: Photo[];
  onClose: () => void;
  onStep: (by: number) => void;
}

/**
 * One photo, large, over the page, as a print with its details written underneath.
 * The arrow keys, the buttons and a sideways swipe all step to its neighbours.
 *
 * The print is cut to the photo's shape before the picture arrives (see `.viewer img` in
 * site.css), and shows a smaller copy until it does, so stepping never leaves an empty
 * frame that then jumps to size.
 */
export function Viewer({ photo, count, near, onClose, onStep }: ViewerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  // Which way the last step went, so the next print can come in from that side.
  const [from, setFrom] = useState(0);
  const small = useMemo(() => standIn(photo), [photo]);

  // Fetch the neighbours' big pictures, once this one is in: it should not have to share
  // the line with them. Kept hold of only while they are neighbours.
  const picture = useRef<HTMLImageElement>(null);
  const ahead = useRef(new Map<string, HTMLImageElement>());
  const nearby = (near ?? []).map((p) => src(p, 1600)).join(' ');
  useEffect(() => {
    const img = picture.current;
    // Not for anyone who has asked their browser to go easy on data.
    if (!img || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const fetchAhead = () => {
      const had = ahead.current;
      ahead.current = new Map(
        nearby.split(' ').filter(Boolean).map((url) => {
          let next = had.get(url);
          if (!next) {
            next = new Image();
            next.decoding = 'async';
            next.src = url;
          }
          return [url, next];
        }),
      );
    };
    if (img.complete) return fetchAhead();
    img.addEventListener('load', fetchAhead, { once: true });
    return () => img.removeEventListener('load', fetchAhead);
  }, [nearby, photo.id]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const step = useCallback(
    (by: number) => {
      if (count < 2) return;
      setFrom(by);
      onStep(by);
    },
    [count, onStep],
  );

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [step]);

  const details = [niceDate(photo), photo.place].filter(Boolean).join(' · ');

  return (
    <dialog
      ref={ref}
      className="viewer"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
    >
      <figure
        key={photo.id}
        data-from={from}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const began = swipe.current;
          swipe.current = null;
          if (!began) return;
          const dx = e.clientX - began.x;
          if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - began.y) * 1.4) step(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <img
          ref={picture}
          src={src(photo, 1600)}
          alt={alt(photo)}
          width={photo.w}
          height={photo.h}
          draggable={false}
          style={
            {
              backgroundColor: photo.color,
              backgroundImage: `url("${small}")`,
              // Its shape, and the widest it can be drawn without going soft: the big file is twice these.
              '--ratio': photo.w / photo.h,
              '--full': `${photo.w * 2}px`,
            } as React.CSSProperties
          }
        />
        <figcaption>
          <strong>
            <Who dogs={photo.dogs} />
            {names(photo) || 'The dogs'}
          </strong>
          {photo.caption && <span>{photo.caption}</span>}
          {details && <span>{details}</span>}
        </figcaption>
      </figure>
      {count > 1 && (
        <>
          <button type="button" className="viewer-step is-prev" onClick={() => step(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14.5 5.5 8 12l6.5 6.5" />
            </svg>
          </button>
          <button type="button" className="viewer-step is-next" onClick={() => step(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9.5 5.5 16 12l-6.5 6.5" />
            </svg>
          </button>
        </>
      )}
      <button type="button" className="viewer-close" onClick={() => ref.current?.close()} aria-label="Close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        </svg>
      </button>
    </dialog>
  );
}
