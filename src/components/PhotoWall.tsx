'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DOG_BY_ID } from '../data/dogs';
import { alt, names, niceDate, src, srcSet, type Photo } from '../data/photos';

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
  // Four across, unless three across leaves no gap at the end of the last row and four would.
  const across = photos.length % 4 !== 0 && photos.length % 3 === 0 ? 3 : 4;

  return (
    <>
      <ul className="wall" data-across={across}>
        {photos.map((photo, i) => (
          <li key={photo.id} style={{ '--tilt': `${((i * 37) % 5) - 2}deg` } as React.CSSProperties}>
            <button type="button" className="wall-photo" onClick={() => setCurrent(photo.id)}>
              <img
                src={src(photo, 800)}
                srcSet={srcSet(photo, 800)}
                sizes={`(max-width: 560px) 50vw, (max-width: 900px) 33vw, ${across === 3 ? 400 : 300}px`}
                alt={alt(photo)}
                width={photo.w}
                height={photo.h}
                loading="lazy"
                decoding="async"
                style={{ backgroundColor: photo.color }}
              />
              <span className="wall-dots" aria-hidden="true">
                {photo.dogs.map((d) => (
                  <i key={d} style={{ background: DOG_BY_ID[d].accent }} />
                ))}
              </span>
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
        <img
          key={photo.id}
          src={src(photo, 1600)}
          alt={alt(photo)}
          width={photo.w}
          height={photo.h}
          style={{ backgroundColor: photo.color, aspectRatio: `${photo.w} / ${photo.h}` }}
        />
        <figcaption>
          <strong>{names(photo) || 'The dogs'}</strong>
          {photo.caption && <span>{photo.caption}</span>}
          {details && <small>{details}</small>}
        </figcaption>
      </figure>
      {count > 1 && (
        <>
          <button type="button" className="viewer-step is-prev" onClick={() => onStep(-1)} aria-label="Previous photo">
            ←
          </button>
          <button type="button" className="viewer-step is-next" onClick={() => onStep(1)} aria-label="Next photo">
            →
          </button>
        </>
      )}
      <button type="button" className="viewer-close" onClick={() => ref.current?.close()} aria-label="Close">
        ×
      </button>
      <span className="viewer-count" aria-hidden="true">
        {index + 1} / {count}
      </span>
    </dialog>
  );
}
