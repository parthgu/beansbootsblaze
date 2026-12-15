import Link from 'next/link';
import { DogPortrait } from '../components/DogPortrait';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { DOGS } from '../data/dogs';
import { getPhotos } from '../lib/photo-store';

export default async function HomePage() {
  return (
    <>
      <Hero />

      <section className="pack scallop">
        <h2>Meet the pack.</h2>
        <ul className="pack-list">
          {DOGS.map((dog) => (
            <li key={dog.id}>
              {/* Each dog in its own doorway. */}
              <Link href={`/${dog.id}`} className={`kennel is-${dog.id}`}>
                <span className="kennel-door">
                  <DogPortrait id={dog.id} kind="pack" />
                </span>
                <span className="kennel-says" aria-hidden="true">
                  {dog.says}
                </span>
                <h3>{dog.name}</h3>
                <p>{dog.tagline}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Latest photos={await getPhotos()} />
    </>
  );
}
