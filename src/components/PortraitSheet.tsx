'use client';

import { useEffect, useState } from 'react';
import { DOGS, type DogId } from '../data/dogs';
import { portrait, type PortraitPose } from '../play/portrait';

/** `pack` is the picture on the home page; `page` is the one at the top of the dog's own page. The cushions are
 *  picked to stand out from the ground they sit on: the lawn at home, then sand, water and fire. */
export const PORTRAIT_LOOKS: Record<'pack' | 'page', Record<DogId, { pose: PortraitPose; cushion: string }>> = {
  pack: {
    beans: { pose: 'sit', cushion: '#f3e3c4' },
    boots: { pose: 'lie', cushion: '#9cc4f2' },
    blaze: { pose: 'bow', cushion: '#f7b7c8' },
  },
  page: {
    beans: { pose: 'bow', cushion: '#8fb6f2' },
    boots: { pose: 'stand', cushion: '#f7a8c6' },
    blaze: { pose: 'sit', cushion: '#ffd25e' },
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
