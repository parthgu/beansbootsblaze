import Link from 'next/link';
import { DogPortrait } from '../components/DogPortrait';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { DOGS } from '../data/dogs';
import { getPhotos } from '../lib/photo-store';

/** How many of the newest photos hang on the washing line. */
const NEWEST = 8;

export default async function HomePage() {
  const photos = await getPhotos();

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

      <Latest photos={photos.slice(0, NEWEST)} count={photos.length} />
    </>
  );
}
