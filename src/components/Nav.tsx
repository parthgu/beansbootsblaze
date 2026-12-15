'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DOGS } from '../data/dogs';
import { DogFace } from './DogFace';
import { Paw } from './Paw';

/** Along the top of every page: a paw for home on the left, the rest on the right. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  return (
    <header className="nav">
      <Link href="/" className="nav-home" aria-label="Beans, Boots & Blaze, home" aria-current={here('/')}>
        <Paw />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" className="nav-link" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link key={d.id} href={`/${d.id}`} className={`nav-link is-${d.id}`} aria-current={here(`/${d.id}`)}>
            <DogFace id={d.id} />
            {d.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
