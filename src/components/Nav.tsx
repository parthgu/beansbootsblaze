'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { DOGS } from '../data/dogs';
import { sfx } from '../lib/sfx';
import { Glyph } from './Glyph';
import { Paw } from './Paw';

/** The pill of links fixed to the top of every page, with the sound switch on the end. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  const muted = useSyncExternalStore(sfx.subscribe, () => sfx.muted, () => false);

  return (
    <header className="nav">
      <Link href="/" className="nav-home" aria-label="Beans, Boots & Blaze, home" aria-current={here('/')} data-sfx="pop:0.8">
        <Paw />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" aria-current={here('/photos')} data-sfx="pop">
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link
            key={d.id}
            href={`/${d.id}`}
            className="nav-dog"
            aria-current={here(`/${d.id}`)}
            style={{ '--accent': d.accent } as React.CSSProperties}
            data-sfx={`bark:${d.id}`}
          >
            <Glyph id={d.id} />
            <span>{d.name}</span>
          </Link>
        ))}
      </nav>
      <button
        type="button"
        className="nav-sound"
        aria-pressed={!muted}
        onClick={() => {
          sfx.unlock();
          sfx.muted = !muted;
          // Switching it on is the one moment it should speak for itself.
          if (muted) window.setTimeout(() => sfx.ta(), 60);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" />
          {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" />}
        </svg>
        <span className="sr-only">{muted ? 'Turn sound on' : 'Turn sound off'}</span>
      </button>
    </header>
  );
}
