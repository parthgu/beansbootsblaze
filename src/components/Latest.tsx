'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PHOTOS, onThisDay, type Photo } from '../data/photos';
import { ARROW_RIGHT } from '../lib/sprites';
import { PhotoWall } from './PhotoWall';
import { Sprite } from './Sprite';

/**
 * The photos laid out on the picnic blanket on the home page. The page is built ahead of
 * time, so it starts with the newest photos; once it is open it checks today's date and,
 * if there are photos from this day in other years, shows those instead.
 */
export function Latest() {
  const [memories, setMemories] = useState<Photo[]>([]);
  useEffect(() => setMemories(onThisDay()), []);

  const strip = memories.length ? memories : PHOTOS.slice(0, 8);
  if (!strip.length) return null;

  return (
    <section className="latest">
      <h2 className="sign">{memories.length ? 'On this day, other years' : 'Fresh off the camera roll'}</h2>
      <div className="blanket">
        <PhotoWall photos={strip} />
        <div className="blanket-foot">
          <Link href="/photos" className="button">
            See all {PHOTOS.length} photos
            <Sprite art={ARROW_RIGHT} style={{ '--sp': '3px' } as React.CSSProperties} />
          </Link>
        </div>
      </div>
    </section>
  );
}
