'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { alt, names, niceDate, src, srcSet, type Photo } from '../data/photos';
import { ARROW_RIGHT, CROSS, FACES } from '../lib/sprites';
import { Sprite } from './Sprite';

interface WallProps {
  photos: Photo[];
  /** Open the viewer on this photo, e.g. after "Fetch me one". */
  open?: string | null;
  onOpenChange?: (id: string | null) => void;
}

/** Whose photo it is: their faces, on a tab at the corner of the print. */
export function Who({ photo }: { photo: Photo }) {
  return (
    <span className="print-who" aria-hidden="true">
      {photo.dogs.map((d) => (
        <Sprite key={d} art={FACES[d]} />
      ))}
    </span>
  );
}

/** A grid of prints. Clicking one opens it large, with arrows to walk through the rest. */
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
        {photos.map((photo) => (
          <li key={photo.id}>
            <button type="button" className="print" onClick={() => setCurrent(photo.id)}>
              <img
                src={src(photo, 800)}
                srcSet={srcSet(photo, 800)}
                sizes="(max-width: 760px) 46vw, (max-width: 1240px) 30vw, 360px"
                alt={alt(photo)}
                width={photo.w}
                height={photo.h}
                loading="lazy"
                decoding="async"
                style={{ backgroundColor: photo.color }}
              />
              <Who photo={photo} />
            </button>
          </li>
        ))}
      </ul>
      {index >= 0 && (
        <Viewer
          photo={photos[index]}
          count={photos.length}
          index={index}
          onClose={() => setCurrent(null)}
          onStep={(by) => setCurrent(photos[(index + by + photos.length) % photos.length].id)}
        />
      )}
    </>
  );
}

interface ViewerProps {
  photo: Photo;
  index: number;
  count: number;
  onClose: () => void;
  onStep: (by: number) => void;
}

/** One photo, large, over the page. Arrow keys and the buttons step to its neighbours. */
export function Viewer({ photo, index, count, onClose, onStep }: ViewerProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onStep(1);
      if (e.key === 'ArrowLeft') onStep(-1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onStep]);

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
      <figure>
        <div className="print">
          <img
            key={photo.id}
            src={src(photo, 1600)}
            alt={alt(photo)}
            width={photo.w}
            height={photo.h}
            style={{ backgroundColor: photo.color, aspectRatio: `${photo.w} / ${photo.h}` }}
          />
        </div>
        <figcaption>
          <strong className="viewer-who">
            <span aria-hidden="true">
              {photo.dogs.map((d) => (
                <Sprite key={d} art={FACES[d]} />
              ))}
            </span>
            {names(photo) || 'The dogs'}
          </strong>
          {photo.caption && <span>{photo.caption}</span>}
          {details && <small>{details}</small>}
        </figcaption>
      </figure>
      {count > 1 && (
        <>
          <button type="button" className="chip viewer-step is-prev" onClick={() => onStep(-1)} aria-label="Previous photo">
            <Sprite art={ARROW_RIGHT} />
          </button>
          <button type="button" className="chip viewer-step is-next" onClick={() => onStep(1)} aria-label="Next photo">
            <Sprite art={ARROW_RIGHT} />
          </button>
        </>
      )}
      <button type="button" className="chip viewer-close" onClick={() => ref.current?.close()} aria-label="Close">
        <Sprite art={CROSS} />
      </button>
      <span className="viewer-count" aria-hidden="true">
        {index + 1} / {count}
      </span>
    </dialog>
  );
}
