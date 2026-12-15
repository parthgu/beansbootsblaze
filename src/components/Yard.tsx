'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { Playground } from '../play/playground';
import '../styles/yard.css';

interface Props {
  /** Share of the height to keep clear at the top, for a heading drawn over the yard. */
  headroom?: number;
  /** And at the bottom, for the buttons that sit on the lawn. */
  footroom?: number;
  /** Filled in with the running park, for the buttons underneath it. */
  park?: RefObject<Playground | null>;
  /** The pointer is over open sky or plain grass. See Playground. */
  onElsewhere?: (x: number, y: number, pressed: boolean) => void;
}

export function Yard({ headroom = 0, footroom, park, onElsewhere }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Playground | null>(null);
  const start = useRef(headroom);
  const elsewhere = useRef(onElsewhere);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    elsewhere.current = onElsewhere;
  }, [onElsewhere]);

  useEffect(() => {
    if (!host.current) return;
    try {
      game.current = new Playground(host.current, {
        headroom: start.current,
        footroom,
        onElsewhere: (x, y, pressed) => elsewhere.current?.(x, y, pressed),
      });
    } catch {
      // No WebGL (very old device, or it is switched off): the rest of the site still works.
      setFailed(true);
      return;
    }
    if (park) park.current = game.current;
    return () => {
      game.current?.dispose();
      game.current = null;
      if (park) park.current = null;
    };
  }, [park, footroom]);

  useEffect(() => {
    game.current?.setHeadroom(headroom);
  }, [headroom]);

  return (
    <div className="yard" ref={host}>
      {failed && <p className="yard-fallback">The dogs need WebGL to come out and play, and this browser has it switched off.</p>}
    </div>
  );
}
