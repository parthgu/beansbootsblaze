'use client';

import { useEffect, useState } from 'react';
import { DOGS, type DogId } from '../data/dogs';
import { portrait, type PortraitPose } from '../play/portrait';

/** `pack` is the picture in "Meet the pack"; `page` is the one at the top of the dog's own page. */
export const PORTRAIT_LOOKS: Record<'pack' | 'page', Record<DogId, { pose: PortraitPose; cushion: string }>> = {
  pack: {
    beans: { pose: 'sit', cushion: '#3fae62' },
    boots: { pose: 'lie', cushion: '#f56aa5' },
    blaze: { pose: 'bow', cushion: '#ff5a36' },
  },
  page: {
    beans: { pose: 'bow', cushion: '#ffd74a' },
    boots: { pose: 'stand', cushion: '#fff3d6' },
    blaze: { pose: 'sit', cushion: '#ff5a36' },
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
