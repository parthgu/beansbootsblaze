'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { Doodle } from './Doodle';
import { Quest } from './Quest';

// The park is the heaviest thing on the site (it brings three.js with it), so it is
// fetched on its own after the heading has painted, and never runs on the server.
const Yard = dynamic(() => import('./Yard').then((m) => m.Yard), { ssr: false });

export function Hero() {
  const hero = useRef<HTMLElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [headroom, setHeadroom] = useState(0.3);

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
      <Yard headroom={headroom} />
      <div className="hero-copy" ref={copy}>
        {/* A sun and two clouds, drawn in the sky behind the park. */}
        <Doodle name="sun" className="sky-sun" />
        <Doodle name="cloud" className="sky-cloud is-near" />
        <Doodle name="cloud" className="sky-cloud is-far" />
        <h1 className="big">
          <span>Beans, Boots</span> <span>&amp; Blaze</span>
        </h1>
        <Quest />
      </div>
    </section>
  );
}
