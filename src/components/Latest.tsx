'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { DOG_BY_ID } from '../data/dogs';
import { alt, onThisDay, src, srcSet, type Photo } from '../data/photos';
import { Viewer, beside } from './PhotoWall';

/**
 * The washing line on the home page. The page is built ahead of time, so it starts
 * with the newest photos; once it is open it checks today's date and, if there are
 * photos from this day in other years, hangs those out instead.
 *
 * `photos` is only the newest few and `count` is how many there are altogether. The photos
 * from this day are asked for by date, so the page never carries the whole collection.
 */
export function Latest({ photos, count }: { photos: Photo[]; count: number }) {
  const [memories, setMemories] = useState<Photo[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    const day = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let wanted = true;
    fetch(`/photos/on/${day}`)
      .then((response) => (response.ok ? (response.json() as Promise<Photo[]>) : []))
      .then((taken) => wanted && setMemories(onThisDay(taken, now)))
      // No memories today, then: the newest photos stay up.
      .catch(() => {});
    return () => {
      wanted = false;
    };
  }, []);

  const strip = memories.length ? memories : photos;
  if (!strip.length) return null;
  const index = open ? strip.findIndex((p) => p.id === open) : -1;

  return (
    <section className="latest scallop">
      <h2>{memories.length ? 'On this day.' : 'Fresh off the camera roll.'}</h2>
      <Clothesline photos={strip} onOpen={setOpen} />
      <Link href="/photos" className="button">
        See all {count} photos
      </Link>
      {index >= 0 && (
        <Viewer
          photo={strip[index]}
          count={strip.length}
          near={beside(strip, index)}
          onClose={() => setOpen(null)}
          onStep={(by) => setOpen(strip[(index + by + strip.length) % strip.length].id)}
        />
      )}
    </section>
  );
}

/**
 * Photos pegged to a washing line. Each peg is the colour of a dog in the photo.
 *
 * It is an ordinary sideways scroller (a trackpad, a swipe, the arrow keys, or a drag with
 * the mouse all move it), and the prints swing on their pegs as the line is pulled along:
 * a spring chases the scroll speed, and settles when it stops.
 */
function Clothesline({ photos, onOpen }: { photos: Photo[]; onOpen: (id: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    // ---- The swing ----
    let angle = 0;
    let speed = 0;
    let pull = 0;
    let lastLeft = el.scrollLeft;
    let before = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - before) / 1000, 0.05);
      before = now;
      const moved = el.scrollLeft - lastLeft;
      lastLeft = el.scrollLeft;
      // The line moving left leaves the prints trailing to the right, and the other way about.
      pull += (Math.max(-9, Math.min(9, moved * 0.35)) - pull) * Math.min(1, dt * 14);
      speed += ((pull - angle) * 120 - speed * 7) * dt;
      angle += speed * dt;
      if (Math.abs(angle) < 0.01 && Math.abs(speed) < 0.01 && Math.abs(pull) < 0.01) {
        el.style.setProperty('--swing', '0deg');
        frame = 0;
        return;
      }
      el.style.setProperty('--swing', `${angle.toFixed(2)}deg`);
      frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame || calm.matches) return;
      before = performance.now();
      lastLeft = el.scrollLeft;
      frame = requestAnimationFrame(tick);
    };
    el.addEventListener('scroll', wake, { passive: true });

    // ---- Dragging it along with a mouse ----
    let from: { x: number; left: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      from = { x: e.clientX, left: el.scrollLeft };
      dragged.current = false;
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      const dx = e.clientX - from.x;
      if (!dragged.current && Math.abs(dx) < 6) return;
      dragged.current = true;
      el.classList.add('is-dragging');
      el.scrollLeft = from.left - dx;
    };
    const up = () => {
      from = null;
      el.classList.remove('is-dragging');
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', wake);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  return (
    <div ref={scroller} className="line" tabIndex={0} role="group" aria-label="Photos on a washing line, scroll sideways for more">
      <ul>
        {photos.map((photo, i) => (
          <li
            key={photo.id}
            style={
              {
                '--tilt': `${(((i * 37) % 7) - 3) * 0.9}deg`,
                // Heavier prints swing a little less.
                '--give': 0.75 + ((i * 29) % 5) * 0.12,
              } as React.CSSProperties
            }
          >
            <button
              type="button"
              className="print"
              onClick={() => {
                // Letting go of a drag is not a click on whatever was under the pointer.
                if (dragged.current) {
                  dragged.current = false;
                  return;
                }
                onOpen(photo.id);
              }}
            >
              <span className="pegs" data-count={photo.dogs.length} aria-hidden="true">
                {photo.dogs.map((d) => (
                  <i key={d} style={{ '--accent': DOG_BY_ID[d].accent } as React.CSSProperties} />
                ))}
              </span>
              <img
                src={src(photo, 800)}
                srcSet={srcSet(photo, 800)}
                sizes="(max-width: 720px) 60vw, 320px"
                alt={alt(photo)}
                width={photo.w}
                height={photo.h}
                loading="lazy"
                decoding="async"
                draggable={false}
                style={{ backgroundColor: photo.color, aspectRatio: `${photo.w} / ${photo.h}` }}
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
