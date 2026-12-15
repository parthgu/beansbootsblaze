'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PHOTOS, onThisDay, type Photo } from '../data/photos';
import { PhotoWall } from './PhotoWall';

/**
 * The photos on the home page. The page is built ahead of time, so it starts with the
 * newest photos; once it is open it checks today's date and, if there are photos from
 * this day in other years, shows those instead.
 */
export function Latest() {
  const [memories, setMemories] = useState<Photo[]>([]);
  useEffect(() => setMemories(onThisDay()), []);

  const strip = memories.length ? memories.slice(0, 8) : PHOTOS.slice(0, 8);
  if (!strip.length) return null;

  return (
    <section className="latest">
      <div className="latest-in">
        <header className="latest-head">
          <h2 className="big">{memories.length ? 'On this day.' : 'Fresh off the camera roll.'}</h2>
          <Link href="/photos" className="key is-big">
            All {PHOTOS.length} photos
          </Link>
        </header>
        <PhotoWall photos={strip} className="is-stagger" />
      </div>
    </section>
  );
}
