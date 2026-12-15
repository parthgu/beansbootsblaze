'use client';

import { useEffect, useRef, useState, ViewTransition } from 'react';
import type { DogId } from '../data/dogs';
import type { DogStage, Hold, Trick } from '../play/dogStage';
import { DogPortrait } from './DogPortrait';

// Four either side of the dog.
const TRICKS: [Trick, string][][] = [
  [
    ['sit', 'Sit'],
    ['down', 'Down'],
    ['up', 'Up!'],
    ['bow', 'Bow'],
  ],
  [
    ['spin', 'Spin'],
    ['shake', 'Shake'],
    ['nap', 'Nap'],
    ['speak', 'Speak'],
  ],
];

/**
 * The dog at the top of its own page. It starts as its picture, which costs one small
 * image. Once the page has settled, the 3D code is fetched and the very same dog comes to
 * life in the picture's place: it watches the pointer, likes being petted, and does the
 * tricks on the buttons either side of it.
 *
 * Anyone who has asked their device for less motion, or whose browser has no WebGL,
 * keeps the picture, and the buttons are not shown.
 */
export function DogPlay({ id, name }: { id: DogId; name: string }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<DogStage | null>(null);
  const [state, setState] = useState<'picture' | 'live' | 'off'>('picture');
  const [hold, setHold] = useState<Hold | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setState('off');
      return;
    }
    let gone = false;
    const start = async () => {
      try {
        const { DogStage } = await import('../play/dogStage');
        if (gone || !host.current) return;
        stage.current = new DogStage(host.current, id, setHold);
        setState('live');
      } catch {
        setState('off');
      }
    };
    // After the first paint, so the 3D code never holds up the page.
    const idle = window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 1200 }) : window.setTimeout(start, 300);
    return () => {
      gone = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [id]);

  return (
    <div className="dog-play" data-state={state}>
      <ViewTransition name={`dog-${id}`} share="dog-morph" default="none">
        <div className="dog-stage" ref={host}>
          <DogPortrait id={id} kind="page" />
        </div>
      </ViewTransition>
      {state !== 'off' &&
        TRICKS.map((side, i) => (
          <div key={i} className="tricks" role="group" aria-label={`Tricks for ${name}`}>
            {side.map(([trick, label]) => (
              <button
                key={trick}
                type="button"
                className="chip"
                disabled={state !== 'live'}
                aria-pressed={trick === 'sit' || trick === 'down' || trick === 'nap' ? hold === trick : undefined}
                onClick={() => stage.current?.do(trick)}
              >
                {label}
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}
