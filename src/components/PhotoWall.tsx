'use client';

import { useEffect, useRef, useState } from 'react';
import { DOG_BY_ID } from '../data/dogs';
import { alt, names, niceDate, src, srcSet, type Photo } from '../data/photos';
import { DogFace } from './DogFace';
import { Icon } from './Icon';

/**
 * The colour peeking out from behind every photo is split between the dogs in it, each in
 * their own colour.
 */
export function whoStripe(photo: Photo): string {
  const colors = photo.dogs.map((d) => DOG_BY_ID[d].accent);
  if (!colors.length) return 'var(--paper-deep)';
  if (colors.length === 1) return colors[0];
  const share = 100 / colors.length;
  return `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${i * share}% ${(i + 1) * share}%`).join(', ')})`;
}

interface TileProps {
  photo: Photo;
  sizes: string;
  eager?: boolean;
  /** Fill the box it is given, rather than taking the photo's own shape. */
  fill?: boolean;
  tabIndex?: number;
  onOpen: (id: string) => void;
}

/** One photo: outlined in pen, coloured in behind, with little faces to say who is in it. */
export function PhotoTile({ photo, sizes, eager, fill, tabIndex, onOpen }: TileProps) {
  return (
    <button
      type="button"
      className="shot"
      data-fill={fill || undefined}
      tabIndex={tabIndex}
      style={{ '--who': whoStripe(photo) } as React.CSSProperties}
      onClick={() => onOpen(photo.id)}
    >
      <img
        src={src(photo, 800)}
        srcSet={srcSet(photo)}
        sizes={sizes}
        alt={alt(photo)}
        width={photo.w}
        height={photo.h}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        style={{ backgroundColor: photo.color }}
      />
      <span className="shot-who" aria-hidden="true">
        {photo.dogs.map((d) => (
          <DogFace key={d} id={d} />
        ))}
      </span>
    </button>
  );
}

interface WallProps {
  photos: Photo[];
  className?: string;
}

/** A plain grid of photos. Clicking one opens it large, with arrows to walk through the rest. */
export function PhotoWall({ photos, className }: WallProps) {
  const [current, setCurrent] = useState<string | null>(null);
  const index = current ? photos.findIndex((p) => p.id === current) : -1;

  return (
    <>
      <ul className={`wall ${className ?? ''}`}>
        {photos.map((photo) => (
          <li key={photo.id}>
            <PhotoTile photo={photo} sizes="(max-width: 560px) 46vw, (max-width: 1000px) 30vw, 280px" onOpen={setCurrent} />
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
        <div className="viewer-frame" style={{ '--who': whoStripe(photo) } as React.CSSProperties}>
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
          <span className="viewer-who" aria-hidden="true">
            {photo.dogs.map((d) => (
              <DogFace key={d} id={d} />
            ))}
          </span>
          <strong>{names(photo) || 'The dogs'}</strong>
          {photo.caption && <span>{photo.caption}</span>}
          {details && <small>{details}</small>}
        </figcaption>
      </figure>
      {count > 1 && (
        <>
          <button type="button" className="key viewer-step is-prev" onClick={() => onStep(-1)} aria-label="Previous photo">
            <Icon name="left" />
          </button>
          <button type="button" className="key viewer-step is-next" onClick={() => onStep(1)} aria-label="Next photo">
            <Icon name="right" />
          </button>
        </>
      )}
      <button type="button" className="key viewer-close" onClick={() => ref.current?.close()} aria-label="Close">
        <Icon name="close" />
      </button>
      <span className="viewer-count" aria-hidden="true">
        {index + 1}/{count}
      </span>
    </dialog>
  );
}
