import Link from 'next/link';
import { DogPortrait } from '../components/DogPortrait';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { DOGS } from '../data/dogs';

export default function HomePage() {
  return (
    <>
      <Hero />

      <section className="meet">
        <h2>Meet the pack.</h2>
        <p className="lede">Same house, three very different ways of running it.</p>
        <ul className="meet-list">
          {DOGS.map((dog) => (
            <li key={dog.id}>
              <Link href={`/${dog.id}`} className="meet-dog" style={{ '--accent': dog.accent } as React.CSSProperties}>
                <DogPortrait id={dog.id} kind="pack" />
                <h3>{dog.name}</h3>
                <p>{dog.tagline}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Latest />
    </>
  );
}
