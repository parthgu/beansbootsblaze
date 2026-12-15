'use client';

import { DEEDS, useDeeds, type Deed } from '../lib/park';

/** What to try next, said the way you would say it to someone standing at the fence. */
const NUDGE: Record<Deed, string> = {
  throw: 'Go on, throw something.',
  pet: 'Now pat somebody.',
  lift: 'Pick a dog up. They allow it.',
  bell: 'Ring the doorbell. Regret it.',
  squirrel: 'Point at the big tree. There is a squirrel.',
  hydrant: 'Poke the fire hydrant.',
  tug: 'Drop the rope between two of them.',
};

/**
 * The one line under the heading. Instead of listing everything the park can do, it
 * suggests one thing, and moves on to the next once you have tried it. It remembers where
 * you got to, so coming back tomorrow picks up from there.
 */
export function Quest() {
  const done = useDeeds();
  const next = DEEDS.find((deed) => !done.includes(deed));
  return (
    <p className="quest" role="status">
      {next ? NUDGE[next] : 'That is everything. Good human.'}
    </p>
  );
}
