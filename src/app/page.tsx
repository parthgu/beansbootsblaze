import { DogCard } from '../components/DogCard';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { DOGS } from '../data/dogs';

export default function HomePage() {
  return (
    <>
      <Hero />

      {/* Everything under the park is more lawn. */}
      <div className="lawn">
        <section className="meet">
          <h2>Meet the pack.</h2>
          <ul className="dog-cards">
            {DOGS.map((dog) => (
              <li key={dog.id}>
                <DogCard dog={dog} />
              </li>
            ))}
          </ul>
        </section>

        <Latest />
      </div>
    </>
  );
}
