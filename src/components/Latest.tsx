'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PHOTOS, onThisDay, type Photo } from '../data/photos';
import { PhotoWall } from './PhotoWall';

/**
 * The strip of photos on the home page. The page is built ahead of time, so it starts
 * with the newest photos; once it is open it checks today's date and, if there are
 * photos from this day in other years, shows those instead.
 */
export function Latest() {
  const [memories, setMemories] = useState<Photo[]>([]);
  useEffect(() => setMemories(onThisDay()), []);

  const strip = memories.length ? memories : PHOTOS.slice(0, 8);
  if (!strip.length) return null;

  return (
    <section className="latest">
      <h2>{memories.length ? 'On this day.' : 'Fresh off the camera roll.'}</h2>
      <p className="lede">
        {memories.length ? 'What they were up to on this date in other years.' : 'The newest ones, before they get buried.'}
      </p>
      <PhotoWall photos={strip} />
      <Link href="/photos" className="button">
        See all {PHOTOS.length} photos
      </Link>
    </section>
  );
}
