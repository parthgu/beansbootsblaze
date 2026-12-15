import Link from 'next/link';
import { DOGS } from '../data/dogs';
import { DogFace } from './DogFace';
import { Doodle } from './Doodle';

/** The last page of the sketchbook. */
export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-in">
        <p className="big footer-sign">
          Good dogs.
          <Doodle name="heart" />
        </p>
        <ul className="footer-heads">
          {DOGS.map((dog) => (
            <li key={dog.id}>
              <Link href={`/${dog.id}`} className={`footer-head is-${dog.id}`} aria-label={dog.name}>
                <DogFace id={dog.id} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
