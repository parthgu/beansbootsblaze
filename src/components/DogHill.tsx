import Link from 'next/link';
import { ViewTransition } from 'react';
import type { DogProfile } from '../data/dogs';
import { DogPortrait } from './DogPortrait';

/**
 * One dog on the home page: a hill in its colour rolling up over whatever came before,
 * with the dog sitting on the crest and its name on the slope. The whole hill is the link.
 */
export function DogHill({ dog }: { dog: DogProfile }) {
  return (
    <Link href={`/${dog.id}`} className="hill" style={{ '--face': dog.accent, '--lip': dog.deep } as React.CSSProperties}>
      {/* Named, so the dog glides from its hill to the top of its own page and back. */}
      <ViewTransition name={`dog-${dog.id}`} share="dog-morph" default="none">
        <DogPortrait id={dog.id} kind="pack" />
      </ViewTransition>
      <span className="hill-words">
        <h2 className="toy">{dog.name}</h2>
        <span>{dog.tagline}</span>
      </span>
    </Link>
  );
}
