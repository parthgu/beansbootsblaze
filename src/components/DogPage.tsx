import Link from 'next/link';
import { BlockWord, type BlockText } from './BlockWord';
import { DogPortrait } from './DogPortrait';
import { PhotoWall } from './PhotoWall';
import { Sprite } from './Sprite';
import { DOGS, DOG_BY_ID, type DogId, type DogMind } from '../data/dogs';
import { PHOTOS } from '../data/photos';
import { ARROW_RIGHT, BEAN, BOOT, FLAME, PAW } from '../lib/sprites';

/** Each dog's page is dressed as their name: beans, boots, and a blaze. */
const PHOTOS_TITLE: Record<DogId, string> = {
  beans: 'A hill of Beans',
  boots: 'Where the boots have been',
  blaze: 'Caught on camera, briefly',
};

/**
 * The dials from `mind` in src/data/dogs.ts, which are what steer each dog round the park
 * on the home page. Shown out of ten. Speed is measured against the fastest a dog can go.
 */
const DIALS: { label: string; of: (mind: DogMind) => number }[] = [
  { label: 'Speed', of: (m) => m.speed / 50 },
  { label: 'Stamina', of: (m) => m.stamina },
  { label: 'Toy drive', of: (m) => m.toyDrive },
  { label: 'Tug of war', of: (m) => m.strength },
  { label: 'Keeps the toy', of: (m) => m.keeper },
  { label: 'Barking', of: (m) => m.barky },
  { label: 'Starts games', of: (m) => m.social },
];

// left %, top %, pixel size, colour
const BEANS: [number, number, number, string][] = [
  [3, 16, 9, '#58a85c'], [13, 74, 6, '#f06a9b'], [7, 90, 10, '#e8483f'], [24, 13, 5, '#5b8fe8'], [34, 86, 7, '#9b7be0'],
  [45, 10, 6, '#e8483f'], [60, 91, 5, '#58a85c'], [70, 13, 9, '#f06a9b'], [81, 80, 7, '#5b8fe8'], [92, 30, 6, '#58a85c'],
  [95, 88, 9, '#f2903a'], [86, 9, 5, '#9b7be0'], [49, 95, 8, '#5b8fe8'], [1, 46, 5, '#f2903a'],
];

// left %, top %, boot colour, sole colour
const WELLIES: [number, number, string, string][] = [
  [4, 15, '#ffd25e', '#fff6d6'], [16, 70, '#f06a9b', '#8d2552'], [45, 11, '#9b7be0', '#4f3a8a'], [53, 82, '#ffd25e', '#fff6d6'],
  [67, 13, '#f06a9b', '#8d2552'], [81, 78, '#5b8fe8', '#e3f1ff'], [92, 22, '#ffd25e', '#fff6d6'], [36, 88, '#5b8fe8', '#e3f1ff'],
];

function Motif({ id }: { id: DogId }) {
  if (id === 'beans') {
    return (
      <div className="motif motif-beans" aria-hidden="true">
        {BEANS.map(([left, top, size, color], i) => (
          <Sprite
            key={i}
            art={BEAN}
            style={{ left: `${left}%`, top: `${top}%`, '--sp': `${size}px`, '--bean': color, animationDelay: `${-i * 0.27}s`, scale: i % 2 ? '-1 1' : undefined } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }
  if (id === 'boots') {
    // Wellies bobbing in the pool, over a trail of her white paw prints.
    return (
      <div className="motif motif-boots" aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => {
          const x = 2 + i * 8;
          const y = 82 - i * 4.2 + Math.sin(i * 0.9) * 9 + (i % 2 ? 5 : -5);
          return <Sprite key={`p${i}`} art={PAW} className="print-step" style={{ left: `${x}%`, top: `${y}%`, rotate: '90deg' }} />;
        })}
        {WELLIES.map(([left, top, boot, sole], i) => (
          <Sprite
            key={i}
            art={BOOT}
            className="welly"
            style={{ left: `${left}%`, top: `${top}%`, '--boot': boot, '--sole': sole, animationDelay: `${-i * 0.33}s`, scale: i % 2 ? '-1 1' : undefined } as React.CSSProperties}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="motif motif-blaze" aria-hidden="true">
      <div className="flames">
        {Array.from({ length: 17 }, (_, i) => (
          <span key={i} className="flip" style={{ '--delay': `${-((i * 0.13) % 0.4)}s` } as React.CSSProperties}>
            <Sprite art={FLAME[0]} />
            <Sprite art={FLAME[1]} />
          </span>
        ))}
      </div>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} className="ember" style={{ left: `${6 + ((i * 61) % 88)}%`, animationDelay: `${-((i * 0.9) % 4)}s`, animationDuration: `${3.4 + (i % 4) * 0.7}s` }} />
      ))}
    </div>
  );
}

export function DogPage({ id }: { id: DogId }) {
  const dog = DOG_BY_ID[id];
  const photos = PHOTOS.filter((p) => p.dogs.includes(id));
  const next = DOGS[(DOGS.findIndex((d) => d.id === id) + 1) % DOGS.length];

  return (
    <div className={`dog-page is-${id}`} style={{ '--accent': dog.accent } as React.CSSProperties}>
      <section className="dog-hero">
        <Motif id={id} />
        <div className="dog-hero-inner">
          <div className="dog-title">
            <h1>
              <span className="sr-only">{dog.name}</span>
              <BlockWord text={dog.name.toUpperCase() as BlockText} />
            </h1>
            <p>{dog.tagline}</p>
          </div>
          <DogPortrait id={id} kind="page" />
        </div>
      </section>

      <section className="dog-sheet">
        <dl className="dog-facts block">
          {dog.facts.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
          <div>
            <dt>Photos</dt>
            <dd>{photos.length}</dd>
          </div>
        </dl>

        <div className="dog-dials block">
          <h2>How {dog.name} plays</h2>
          <ul>
            {DIALS.map(({ label, of }) => {
              const score = Math.max(0, Math.min(10, Math.round(of(dog.mind) * 10)));
              return (
                <li key={label}>
                  {label}
                  <span className="pips" role="img" aria-label={`${score} out of 10`}>
                    {Array.from({ length: 10 }, (_, i) => (
                      <i key={i} className={i < score ? 'is-on' : undefined} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
          <p>
            Hears the doorbell in <strong>{dog.mind.reaction} seconds</strong>. These are the same dials that steer {dog.name} round{' '}
            <Link href="/">the park</Link>.
          </p>
        </div>
      </section>

      <section className="dog-photos">
        <h2 className="sign">{PHOTOS_TITLE[id]}</h2>
        {photos.length ? <PhotoWall photos={photos} /> : <p className="empty">No photos of {dog.name} yet.</p>}
      </section>

      <nav className="dog-next" aria-label="Next dog">
        <Link href={`/${next.id}`} className={`block to-${next.id}`} aria-label={`Next: ${next.name}`}>
          <DogPortrait id={next.id} kind="pack" />
          <BlockWord text={next.name.toUpperCase() as BlockText} />
          <Sprite art={ARROW_RIGHT} />
        </Link>
      </nav>
    </div>
  );
}
