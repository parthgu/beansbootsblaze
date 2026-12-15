import { DOG_BY_ID, type DogId } from '../data/dogs';
import portraits from '../data/portraits.json';

/** `pack` is the picture on the dog's card; `page` is the one at the top of the dog's own page. */
export type PortraitKind = 'pack' | 'page';

const FILES = portraits as Record<string, { src: string; w: number; h: number }>;

/**
 * A still of one dog: the same voxel model that plays in the park, sitting on a cushion.
 * The pictures are drawn ahead of time by `npm run portraits`, so showing one costs a
 * small image and no 3D code at all.
 */
export function DogPortrait({ id, kind, className, alt }: { id: DogId; kind: PortraitKind; className?: string; alt?: string }) {
  const file = FILES[`${id}-${kind}`];
  return (
    <div className={`portrait ${className ?? ''}`}>
      {file && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={file.src}
          alt={alt ?? `A voxel model of ${DOG_BY_ID[id].name}`}
          width={file.w}
          height={file.h}
          // The one on a dog's own page is the first thing you see there; the others are further down.
          loading={kind === 'page' ? 'eager' : 'lazy'}
          decoding="async"
        />
      )}
    </div>
  );
}
