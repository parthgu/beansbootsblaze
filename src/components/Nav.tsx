'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DOGS } from '../data/dogs';
import { Paw } from './Paw';

/**
 * The header is a dog collar: a yellow strap across the top of every page, stitched along
 * both edges, with the way home hanging from it as a name tag.
 */
export function Nav() {
  const path = usePathname().replace(/\/+$/, '') || '/';
  const here = (to: string) => (path === to ? ('page' as const) : undefined);
  return (
    <header className="collar">
      <Link href="/" className="collar-tag" aria-label="Beans, Boots & Blaze, home" aria-current={here('/')}>
        <Paw />
      </Link>
      <nav aria-label="Main">
        <Link href="/photos" aria-current={here('/photos')}>
          Photos
        </Link>
        {DOGS.map((d) => (
          <Link key={d.id} href={`/${d.id}`} aria-current={here(`/${d.id}`)}>
            <i style={{ background: d.accent }} aria-hidden="true" />
            {d.name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
