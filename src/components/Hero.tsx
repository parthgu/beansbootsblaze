'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';

// The park is the heaviest thing on the site (it brings three.js with it), so it is
// fetched on its own after the heading has painted, and never runs on the server.
const Yard = dynamic(() => import('./Yard').then((m) => m.Yard), { ssr: false });

/** How far the park climbs up the heading, as a share of the heading's own height. */
const TUCK = 0.16;

export function Hero() {
  const hero = useRef<HTMLElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [headroom, setHeadroom] = useState(0.3);

  // The heading floats in the sky behind the park, and the rooftop and the trees stand a
  // little way up in front of it. Work out how much of the hero to keep clear so that only
  // the feet of the letters are covered, however they wrap.
  useEffect(() => {
    const measure = () => {
      if (!hero.current || !copy.current || !title.current) return;
      // The heading is pinned to the window (see site.css), so its height is how much of
      // the hero it takes up.
      const clear = copy.current.offsetHeight - title.current.offsetHeight * TUCK;
      setHeadroom(Math.round((clear / hero.current.offsetHeight) * 100) / 100);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (hero.current) ro.observe(hero.current);
    if (copy.current) ro.observe(copy.current);
    // The real font is a different width from the fallback, so measure again once it is in.
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, []);

  return (
    <section className="hero" ref={hero}>
      <div className="sky" aria-hidden="true">
        <i /><i /><i />
      </div>
      <Yard headroom={headroom} />
      <div className="hero-copy" ref={copy}>
        <h1 ref={title} className="toy">
          <span>Beans,</span> <span>Boots</span> <span>&amp; Blaze.</span>
        </h1>
      </div>
    </section>
  );
}
