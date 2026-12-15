'use client';

import { useEffect, useRef, useState } from 'react';
import type { DogId } from '../data/dogs';
import { didDeed, sawDogs } from '../lib/park';
import { Playground } from '../play/playground';
import { describe } from '../play/status';
import { Icon } from './Icon';
import '../styles/yard.css';

interface Props {
  /** Share of the height to keep clear at the top, for a heading drawn over the yard. */
  headroom?: number;
}

const MUTE_KEY = 'bbb:muted';

export function Yard({ headroom = 0 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Playground | null>(null);
  const start = useRef(headroom);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    let park: Playground;
    try {
      park = new Playground(host.current, { headroom: start.current, onDeed: didDeed });
    } catch {
      // No WebGL (very old device, or it is switched off): the rest of the site still works.
      setFailed(true);
      return;
    }
    game.current = park;

    // Twice a second, note what each dog is up to, for the "last seen" lines further down the page.
    const report = () => {
      const now = {} as Record<DogId, string>;
      for (const dog of park.world.dogs) now[dog.profile.id] = describe(dog, park.world);
      sawDogs(now);
    };
    report();
    const watch = window.setInterval(report, 500);

    return () => {
      window.clearInterval(watch);
      park.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => {
    game.current?.setHeadroom(headroom);
  }, [headroom]);

  useEffect(() => {
    if (game.current) game.current.sounds.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* private mode */
    }
  }, [muted]);

  return (
    <div className="yard" ref={host}>
      {failed ? (
        <p className="yard-fallback">The dogs need WebGL to come out and play, and this browser has it switched off.</p>
      ) : (
        <button type="button" className="key yard-sound" aria-pressed={!muted} onClick={() => setMuted((m) => !m)}>
          <Icon name={muted ? 'mute' : 'sound'} />
          <span className="sr-only">{muted ? 'Turn sound on' : 'Turn sound off'}</span>
        </button>
      )}
    </div>
  );
}
