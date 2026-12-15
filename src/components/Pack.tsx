import Link from 'next/link';
import { DOGS } from '../data/dogs';
import { DogPortrait } from './DogPortrait';
import { LastSeen } from './LastSeen';

/** Three cards, cut to size: the biggest dog gets the biggest one. */
export function Pack() {
  return (
    <section className="pack">
      <h2 className="big">
        Meet <span className="hl">the pack.</span>
      </h2>
      <ol className="pack-row">
        {DOGS.map((dog) => (
          <li key={dog.id} className={`card is-${dog.id}`}>
            <DogPortrait id={dog.id} kind="pack" />
            <h3 className="big">
              <Link href={`/${dog.id}`}>{dog.name}</Link>
            </h3>
            <p className="card-line">{dog.tagline}</p>
            <LastSeen id={dog.id} otherwise="somewhere in the park" />
          </li>
        ))}
      </ol>
    </section>
  );
}
