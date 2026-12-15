import Link from 'next/link';
import { DOGS } from '../data/dogs';
import { DogPortrait } from './DogPortrait';

/** Every page ends on the lawn, with the three of them sitting on it. */
export function Footer() {
  return (
    <footer className="footer">
      <ul className="footer-dogs">
        {DOGS.map((dog) => (
          <li key={dog.id}>
            <Link href={`/${dog.id}`} aria-label={dog.name}>
              <DogPortrait id={dog.id} kind="pack" />
            </Link>
          </li>
        ))}
      </ul>
      <p>Made for three very good dogs.</p>
    </footer>
  );
}
