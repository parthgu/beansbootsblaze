'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';

// The park is the heaviest thing on the site (it brings three.js with it), so it is
// fetched on its own after the heading has painted, and never runs on the server.
const Yard = dynamic(() => import('./Yard').then((m) => m.Yard), { ssr: false });

export function Hero() {
  const hero = useRef<HTMLElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [headroom, setHeadroom] = useState(0.24);

  // Keep the yard clear of the heading, however the heading wraps.
  useEffect(() => {
    const measure = () => {
      if (!hero.current || !copy.current) return;
      // The heading is pinned to the top of the window (see site.css), so its height is
      // how much of the hero it takes up.
      setHeadroom(Math.round((copy.current.offsetHeight / hero.current.offsetHeight) * 100) / 100);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (hero.current) ro.observe(hero.current);
    if (copy.current) ro.observe(copy.current);
    return () => ro.disconnect();
  }, []);

  return (
    <section className="hero" ref={hero}>
      <div className="sky" aria-hidden="true">
        <i /><i /><i /><i />
      </div>
      <Yard headroom={headroom} />
      <div className="hero-copy" ref={copy}>
        <h1>Beans, Boots &amp; Blaze.</h1>
        <p>Three dogs and a whole dog park. Throw a toy, ring the bell, pick somebody up.</p>
      </div>
    </section>
  );
}
