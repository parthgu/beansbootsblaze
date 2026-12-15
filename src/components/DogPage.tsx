import Link from 'next/link';
import { Boot } from './Boot';
import { DogPortrait } from './DogPortrait';
import { Paw } from './Paw';
import { PhotoWall } from './PhotoWall';
import { DOGS, DOG_BY_ID, type DogId } from '../data/dogs';
import { PHOTOS } from '../data/photos';

/** Each dog's page is dressed as their name: beans, boots, and a blaze. */
const PHOTOS_TITLE: Record<DogId, string> = {
  beans: 'A hill of Beans.',
  boots: 'Where the boots have been.',
  blaze: 'Caught on camera, briefly.',
};

// Four paws, four boots: one stands on each of her fact cards.
const BOOT_RACK: { kind: 'rain' | 'snow'; color: string; trim?: string }[] = [
  { kind: 'rain', color: '#ffcf3f', trim: '#fff6d6' },
  { kind: 'snow', color: '#e8588f', trim: '#8d2552' },
  { kind: 'rain', color: '#5fa8ee', trim: '#e3f1ff' },
  { kind: 'snow', color: '#9b7be0', trim: '#4f3a8a' },
];

// left %, top %, size px, turn deg
const FLOATING_BOOTS: [number, number, number, number][] = [
  [3, 14, 96, -18], [15, 68, 64, 24], [27, 18, 58, 14], [45, 10, 72, -26], [52, 80, 88, 12],
  [66, 14, 60, 30], [80, 76, 70, -14], [91, 22, 84, 16], [94, 66, 56, -32], [36, 88, 54, -8],
];

const BEAN_COLORS = ['#58a85c', '#f2a23a', '#e8588f', '#8a5a36', '#f6d04d', '#6aa9e9'];
// left %, top %, size px, turn deg
const BEANS: [number, number, number, number][] = [
  [3, 13, 92, -30], [12, 70, 58, 40], [7, 88, 104, 12], [24, 22, 50, 80], [33, 84, 70, -50],
  [45, 9, 62, 20], [60, 90, 54, 64], [69, 11, 96, -18], [80, 78, 76, 36], [91, 30, 56, -70],
  [95, 86, 92, 8], [86, 5, 46, 50], [49, 96, 80, -24], [1, 44, 52, 60],
];

function Motif({ id }: { id: DogId }) {
  if (id === 'beans') {
    return (
      <div className="motif motif-beans" aria-hidden="true">
        {BEANS.map(([left, top, size, turn], i) => (
          <i
            key={i}
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: size,
              height: size * 0.62,
              background: BEAN_COLORS[i % BEAN_COLORS.length],
              rotate: `${turn}deg`,
              animationDelay: `${-i * 0.7}s`,
            }}
          />
        ))}
      </div>
    );
  }
  if (id === 'boots') {
    // Boots drifting about the way beans do on Beans's page, over a trail of her white paw prints.
    return (
      <div className="motif motif-boots" aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => {
          const x = 2 + i * 8;
          const y = 82 - i * 4.2 + Math.sin(i * 0.9) * 9 + (i % 2 ? 5 : -5);
          return (
            <span key={i} className="print" style={{ left: `${x}%`, top: `${y}%`, rotate: `${62 + (i % 2 ? 14 : -14)}deg`, animationDelay: `${i * 0.14}s` }}>
              <Paw />
            </span>
          );
        })}
        {FLOATING_BOOTS.map(([left, top, size, turn], i) => (
          <span
            key={i}
            className="floater"
            style={{ left: `${left}%`, top: `${top}%`, width: size, rotate: `${turn}deg`, animationDelay: `${-i * 0.8}s` }}
          >
            <Boot {...BOOT_RACK[i % BOOT_RACK.length]} />
          </span>
        ))}
      </div>
    );
  }
  const row = (count: number, seed: number) =>
    Array.from({ length: count }, (_, i) => (
      <svg
        key={i}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          height: `${52 + ((i * seed) % 48)}%`,
          animationDelay: `${-((i * 0.37 * seed) % 1.6)}s`,
          animationDuration: `${1.2 + ((i * 7) % 5) * 0.17}s`,
        }}
      >
        <path d="M54 0C55 24 86 42 83 69 81 88 67 100 50 100S19 88 17 69C15 51 27 44 31 25 38 36 49 29 54 0Z" />
      </svg>
    ));
  return (
    <div className="motif motif-blaze" aria-hidden="true">
      <div className="flames is-back">{row(11, 53)}</div>
      <div className="flames is-front">{row(16, 31)}</div>
      {Array.from({ length: 12 }, (_, i) => (
        <i key={i} className="ember" style={{ left: `${6 + ((i * 61) % 88)}%`, animationDelay: `${-((i * 0.9) % 5)}s`, animationDuration: `${3.4 + (i % 4) * 0.7}s` }} />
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
            <h1>{dog.name}</h1>
            <p>{dog.tagline}</p>
          </div>
          <DogPortrait id={id} kind="page" />
        </div>
      </section>

      <section className="dog-facts">
        <dl>
          {dog.facts.map((fact, i) => (
            <div key={fact.label}>
              {id === 'boots' && <Boot className="fact-boot" {...BOOT_RACK[i % BOOT_RACK.length]} />}
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
          <div>
            {id === 'boots' && <Boot className="fact-boot" {...BOOT_RACK[3]} />}
            <dt>Photos</dt>
            <dd>{photos.length}</dd>
          </div>
        </dl>
      </section>

      <section className="dog-photos">
        <h2>{PHOTOS_TITLE[id]}</h2>
        {photos.length ? <PhotoWall photos={photos} /> : <p className="empty">No photos of {dog.name} yet.</p>}
      </section>

      <Link href={`/${next.id}`} className="dog-next" style={{ '--accent': next.accent } as React.CSSProperties}>
        <span>Next up</span>
        <strong>{next.name}</strong>
      </Link>
    </div>
  );
}
