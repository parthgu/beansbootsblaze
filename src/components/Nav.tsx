'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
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

  return (
    <header className="nav">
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
