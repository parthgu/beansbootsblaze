'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { DOGS } from '../data/dogs';
import { sfx } from '../lib/sfx';
import { Glyph } from './Glyph';
import { Paw } from './Paw';

/** The pill of links fixed to the top of every page. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);

  // The navigation is on every page, so it is where the site starts listening for the first
  // press that lets the home page make a sound. Nothing here makes one itself.
  useEffect(() => sfx.arm(), []);

  // Holds still how far down the top of every page starts (--top-inset in base.css). An app
  // that shows the page under a bar of its own slides the bar away as you scroll, and the
  // top of the page would shrink after it, pulling everything on screen up mid-scroll. So
  // more cover is taken at once (nothing may end up underneath), less is ignored, and a
  // turn of the phone starts again.
  const probe = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = probe.current;
    if (!el) return;
    const root = document.documentElement;
    let width = 0;
    let held = -1;
    const measure = () => {
      const w = root.clientWidth;
      const h = el.offsetHeight;
      if (w === width && h <= held) return;
      width = w;
      held = h;
      root.style.setProperty('--top-inset', `${h}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--top-inset');
    };
  }, []);

  return (
    <header className="nav">
      <span className="nav-probe" ref={probe} aria-hidden="true" />
      <Link href="/" className="nav-home" aria-label="Beans, Boots & Blaze, home" aria-current={here('/')}>
        <Paw />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link key={d.id} href={`/${d.id}`} className="nav-dog" aria-current={here(`/${d.id}`)}>
            <Glyph id={d.id} />
            <span>{d.name}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}
