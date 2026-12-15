import { ViewTransition } from 'react';
import { DOGS, DOG_BY_ID, type DogId, type DogMind } from '../data/dogs';
import { PHOTOS } from '../data/photos';
import { DogCard } from './DogCard';
import { DogPortrait } from './DogPortrait';
import { Paw } from './Paw';
import { PhotoWall } from './PhotoWall';

const PHOTOS_TITLE: Record<DogId, string> = {
  beans: 'A hill of Beans.',
  boots: 'Where the boots have been.',
  blaze: 'Caught on camera, briefly.',
};

// Each dog's page is sprinkled with the thing it is named after: beans, boots, and a blaze.
const SHAPES: Record<DogId, { box: string; path: string }> = {
  beans: {
    box: '0 0 100 62',
    path: 'M18 8C32-2 46 10 60 10 72 10 82 0 92 8c12 10 8 36-8 46-16 10-50 10-68 0C0 44 2 20 18 8Z',
  },
  boots: {
    box: '0 0 110 124',
    path: 'M32 8H64Q67 8 67 11L65 62Q65 72 77 76 98 82 98 96V100H100Q103 100 103 103V108Q103 112 99 112H46V119H28Q24 119 24 115V70Q30 40 29 11 29 8 32 8Z',
  },
  blaze: {
    box: '0 0 100 100',
    path: 'M54 0C55 24 86 42 83 69 81 88 67 100 50 100S19 88 17 69C15 51 27 44 31 25 38 36 49 29 54 0Z',
  },
};

// left %, top %, width in rem, turn in degrees. Kept to the edges, clear of the dog.
const SCATTER: [number, number, number, number][] = [
  [4, 12, 5.5, -24], [20, 74, 3.6, 30], [9, 52, 4.4, 14], [33, 6, 3.4, 60], [46, 84, 4.8, -40],
  [58, 4, 4, 22], [70, 90, 3.4, 50], [84, 8, 5.6, -16], [93, 44, 3.8, 34], [78, 60, 3, -58],
];

function Motif({ id }: { id: DogId }) {
  const shape = SHAPES[id];
  return (
    <div className="motif" aria-hidden="true">
      {SCATTER.map(([left, top, width, turn], i) => (
        <svg
          key={i}
          viewBox={shape.box}
          style={{ left: `${left}%`, top: `${top}%`, width: `${width}rem`, rotate: `${turn}deg`, animationDelay: `${-i * 0.7}s` }}
        >
          <path d={shape.path} />
        </svg>
      ))}
    </div>
  );
}

// The parts of a dog's `mind` that run from 0 to 1, scored out of five paws. These are the
// very numbers the park runs on: change one in src/data/dogs.ts and the dog in the yard
// changes with its score.
const TRAITS: [keyof DogMind, string][] = [
  ['stamina', 'Energy'],
  ['toyDrive', 'Toy obsession'],
  ['strength', 'Tug of war'],
  ['keeper', 'Keeping the toy'],
  ['barky', 'Barking'],
  ['social', 'Starting games'],
];
const PAWS = 5;

export function DogPage({ id }: { id: DogId }) {
  const dog = DOG_BY_ID[id];
  const photos = PHOTOS.filter((p) => p.dogs.includes(id));
  const others = DOGS.filter((d) => d.id !== id);

  return (
    <div className={`dog-page is-${id}`} style={{ '--face': dog.accent, '--lip': dog.deep } as React.CSSProperties}>
      <section className="dog-hero">
        <Motif id={id} />
        <h1 className="toy">{dog.name}</h1>
        {/* Shares a name with this dog's picture on the home page and on the cards, so the dog
            travels between them when you follow the link. */}
        <ViewTransition name={`dog-${id}`} share="dog-morph" default="none">
          <DogPortrait id={id} kind="page" />
        </ViewTransition>
        <p className="dog-tagline">{dog.tagline}</p>
      </section>

      <section className="dog-about" aria-label={`About ${dog.name}`}>
        <dl className="facts">
          {dog.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <ul className="traits">
          {TRAITS.map(([key, label]) => {
            const score = Math.max(1, Math.round(dog.mind[key] * PAWS));
            return (
              <li key={key}>
                <span>{label}</span>
                <span className="paws" role="img" aria-label={`${score} out of ${PAWS}`}>
                  {Array.from({ length: PAWS }, (_, i) => (
                    <Paw key={i} className={i < score ? 'is-on' : undefined} />
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="dog-photos">
        <h2 className="toy">{PHOTOS_TITLE[id]}</h2>
        {photos.length ? <PhotoWall photos={photos} /> : <p className="empty">No photos of {dog.name} yet.</p>}
      </section>

      <section className="dog-others">
        <h2 className="toy">The rest of the pack.</h2>
        <ul className="dog-cards">
          {others.map((other) => (
            <li key={other.id}>
              <DogCard dog={other} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
