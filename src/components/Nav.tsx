'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DOGS } from '../data/dogs';
import { FACES, PAW } from '../lib/sprites';
import { Sprite } from './Sprite';

/** The row of blocks fixed to the top of every page. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  return (
    <header className="nav">
      <Link href="/" className="chip nav-home" aria-label="Beans, Boots & Blaze, home">
        <Sprite art={PAW} />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" className="chip" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link key={d.id} href={`/${d.id}`} className="chip" aria-current={here(`/${d.id}`)} style={{ '--accent': d.accent } as React.CSSProperties}>
            <Sprite art={FACES[d.id]} />
            {d.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
