import Link from 'next/link';
import type { DogProfile } from '../data/dogs';
import { DogPortrait } from './DogPortrait';

/** One dog as a big block of its colour, with the dog sitting on top. The whole card is the link. */
export function DogCard({ dog }: { dog: DogProfile }) {
  return (
    <Link href={`/${dog.id}`} className="dog-card" style={{ '--face': dog.accent, '--lip': dog.deep } as React.CSSProperties}>
      <DogPortrait id={dog.id} kind="pack" />
      <h3 className="toy">{dog.name}</h3>
      <p>{dog.tagline}</p>
    </Link>
  );
}
