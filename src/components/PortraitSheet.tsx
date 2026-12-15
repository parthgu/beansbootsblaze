'use client';

import { useEffect, useState } from 'react';
import { DOGS, type DogId } from '../data/dogs';
import { portrait, type PortraitPose } from '../play/portrait';

/** `pack` is the picture on a dog's card; `page` is the one at the top of its own page. */
// Every dog gets the same cream cushion: it sits well on all three of their colours and on the grass.
const CUSHION = '#f1dfbf';

export const PORTRAIT_LOOKS: Record<'pack' | 'page', Record<DogId, { pose: PortraitPose; cushion: string }>> = {
  pack: {
    beans: { pose: 'sit', cushion: CUSHION },
    boots: { pose: 'lie', cushion: CUSHION },
    blaze: { pose: 'bow', cushion: CUSHION },
  },
  page: {
    beans: { pose: 'bow', cushion: CUSHION },
    boots: { pose: 'stand', cushion: CUSHION },
    blaze: { pose: 'sit', cushion: CUSHION },
  },
};

/**
 * Every portrait, drawn live from the same models as the park. `npm run portraits` opens
 * this page and saves each picture to public/portraits, which is what the site then serves.
 * Run it again whenever a dog's look, a pose or a cushion colour changes.
 */
export default function PortraitSheet() {
  const [shots, setShots] = useState<{ key: string; url: string }[]>([]);
  useEffect(() => {
    const out: { key: string; url: string }[] = [];
    for (const kind of ['pack', 'page'] as const)
      for (const dog of DOGS) {
        const { pose, cushion } = PORTRAIT_LOOKS[kind][dog.id];
        out.push({ key: `${dog.id}-${kind}`, url: portrait(dog.id, pose, cushion) });
      }
    setShots(out);
  }, []);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, padding: '6rem 2rem 2rem' }}>
      {shots.map((shot) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={shot.key} data-portrait={shot.key} src={shot.url} alt={shot.key} />
      ))}
    </div>
  );
}
