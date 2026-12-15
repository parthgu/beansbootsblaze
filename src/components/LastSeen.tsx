'use client';

import type { DogId } from '../data/dogs';
import { useLastSeen } from '../lib/park';

/**
 * "Last seen digging in the sandpit." Reported by the park on the home page, and still true
 * (if a little out of date) once you have wandered off to another page.
 */
export function LastSeen({ id, otherwise }: { id: DogId; otherwise?: string }) {
  const doing = useLastSeen(id) ?? otherwise;
  if (!doing) return null;
  return <p className="seen">Last seen {doing}.</p>;
}
