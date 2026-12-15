'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DogId } from '../data/dogs';
import { alt, names, niceDate, src, srcSet, type Photo } from '../data/photos';
import { sfx } from '../lib/sfx';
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
          <li key={photo.id} style={{ '--tilt': `${((i * 37) % 5) - 2}deg` } as React.CSSProperties}>
            <button type="button" className="wall-photo" data-sfx="flip" onClick={() => setCurrent(photo.id)}>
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
          </li>
        ))}
      </ul>
      {index >= 0 && (
        <Viewer
          photo={photos[index]}
          count={photos.length}
          onClose={() => setCurrent(null)}
          onStep={(by) => setCurrent(photos[(index + by + photos.length) % photos.length].id)}
        />
      )}
    </>
  );
}

interface ViewerProps {
  photo: Photo;
  count: number;
  onClose: () => void;
  onStep: (by: number) => void;
}

/**
 * One photo, large, over the page, as a print with its details written underneath.
 * The arrow keys, the buttons and a sideways swipe all step to its neighbours.
 */
export function Viewer({ photo, count, onClose, onStep }: ViewerProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  // Which way the last step went, so the next print can come in from that side.
  const [from, setFrom] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const step = useCallback(
    (by: number) => {
      if (count < 2) return;
      sfx.tick(by > 0 ? 1.15 : 0.9);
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
      onClose={() => {
        sfx.unpop();
        onClose();
      }}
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
          src={src(photo, 1600)}
          alt={alt(photo)}
          width={photo.w}
          height={photo.h}
          draggable={false}
          style={{ backgroundColor: photo.color, aspectRatio: `${photo.w} / ${photo.h}` }}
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
