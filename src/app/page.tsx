import { DogHill } from '../components/DogHill';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { DOGS } from '../data/dogs';

export default function HomePage() {
  return (
    <>
      <Hero />

      {/* Three hills, one per dog, each rolling up over the last. */}
      <section className="hills" aria-label="The pack">
        {DOGS.map((dog) => (
          <DogHill key={dog.id} dog={dog} />
        ))}
      </section>

      {/* And then back onto the lawn, for the photos. */}
      <div className="lawn">
        <Latest />
      </div>
    </>
  );
}
