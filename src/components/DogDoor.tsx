'use client';

import { useRef } from 'react';
import { DOG_BY_ID, type DogId } from '../data/dogs';
import { DogPortrait } from './DogPortrait';

/**
 * The dog at the top of its own page, standing in its doorway. Press it and it says
 * hello: a hop, a speech bubble, and a bark in its own voice (the bark is the SoundBoard's
 * doing, through `data-sfx`).
 */
export function DogDoor({ id }: { id: DogId }) {
  const dog = DOG_BY_ID[id];
  const door = useRef<HTMLDivElement>(null);

  const hello = () => {
    const el = door.current;
    if (!el) return;
    // Take the class off and put it back, so a second press starts the hop again.
    el.classList.remove('is-hello');
    void el.offsetWidth;
    el.classList.add('is-hello');
  };

  return (
    <div ref={door} className="dog-door">
      <button type="button" data-sfx={`bark:${id}`} onClick={hello} aria-label={`Say hello to ${dog.name}`}>
        <DogPortrait id={id} kind="page" />
      </button>
      <span className="dog-says" aria-hidden="true">
        {dog.says}
      </span>
    </div>
  );
}
