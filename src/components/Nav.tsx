'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DOGS } from '../data/dogs';
import { Paw } from './Paw';

/** The pill of links fixed to the top of every page. */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  return (
    <header className="nav">
      <Link href="/" className="nav-home" aria-label="Beans, Boots & Blaze, home">
        <Paw />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link key={d.id} href={`/${d.id}`} aria-current={here(`/${d.id}`)} style={{ '--accent': d.accent } as React.CSSProperties}>
            {d.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
