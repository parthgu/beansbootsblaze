'use client';

import { useEffect, useRef, useState } from 'react';
import { SPEAKER_OFF, SPEAKER_ON } from '../lib/sprites';
import { Playground } from '../play/playground';
import { Sprite } from './Sprite';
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
    try {
      game.current = new Playground(host.current, { headroom: start.current });
    } catch {
      // No WebGL (very old device, or it is switched off): the rest of the site still works.
      setFailed(true);
      return;
    }
    return () => {
      game.current?.dispose();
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
        <button type="button" className="chip yard-sound" aria-pressed={!muted} onClick={() => setMuted((m) => !m)}>
          <Sprite art={muted ? SPEAKER_OFF : SPEAKER_ON} />
          <span className="sr-only">{muted ? 'Turn sound on' : 'Turn sound off'}</span>
        </button>
      )}
    </div>
  );
}
