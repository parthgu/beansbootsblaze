'use client';

import { useEffect } from 'react';
import { DOG_BY_ID, type DogId } from '../data/dogs';
import { sfx } from '../lib/sfx';

/** Makes the sound an element asks for with `data-sfx`. */
function play(el: Element) {
  const [name, arg] = (el.getAttribute('data-sfx') ?? '').split(':');
  if (name === 'pop') sfx.pop(arg ? +arg : 1);
  else if (name === 'unpop') sfx.unpop();
  else if (name === 'tick') sfx.tick();
  else if (name === 'flip') sfx.flip();
  else if (name === 'peg') sfx.peg();
  else if (name === 'ta') sfx.ta();
  else if (name === 'bark' && arg in DOG_BY_ID) sfx.woof(DOG_BY_ID[arg as DogId].mind.voice);
}

/**
 * Gives the whole site its noises. Anything marked `data-sfx` makes that sound when it is
 * pressed: "pop", "pop:1.4" (higher), "unpop", "tick", "flip", "peg", "ta" or "bark:boots".
 * Draws nothing.
 */
export function SoundBoard() {
  useEffect(() => {
    const marked = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.('[data-sfx]');
      return el && !(el as HTMLButtonElement).disabled ? el : null;
    };
    const press = (e: PointerEvent) => {
      // Browsers stay silent until the first press, so the first press is what wakes the sound up.
      sfx.unlock();
      const el = marked(e);
      if (el) play(el);
    };
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
      sfx.unlock();
      const el = marked(e);
      if (el) play(el);
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('keydown', key, true);
    };
  }, []);
  return null;
}
