'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DOGS } from '../data/dogs';
import { Paw } from './Paw';

/** A row of chunky buttons at the top of every page: home, the photos, and one in each dog's colour. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  return (
    <header className="nav">
      <nav aria-label="Main">
        <Link href="/" className="nav-home" aria-label="Beans, Boots & Blaze, home" aria-current={here('/')}>
          <Paw />
        </Link>
        <Link href="/photos" className="nav-photos" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link
            key={d.id}
            href={`/${d.id}`}
            aria-current={here(`/${d.id}`)}
            style={{ '--face': d.accent, '--lip': d.deep } as React.CSSProperties}
          >
            {d.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
