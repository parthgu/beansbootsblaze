import Link from 'next/link';
import { Boot } from './Boot';
import { DogPortrait } from './DogPortrait';
import { Doodle } from './Doodle';
import { LastSeen } from './LastSeen';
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

const BEAN_COLORS = ['#ffd84d', '#ff9cbf', '#ffffff', '#d3c9ff', '#ff7a59', '#8ec5ff'];
// left %, top %, size px, turn deg. They keep clear of the links (top right) and the notes round the dog.
const BEANS: [number, number, number, number][] = [
  [3, 15, 92, -30], [13, 74, 58, 40], [6, 90, 104, 12], [27, 10, 50, 80], [36, 88, 70, -50],
  [47, 7, 62, 20], [60, 92, 54, 64], [57, 14, 80, -18], [80, 86, 76, 36], [24, 97, 56, -70],
  [95, 90, 92, 8], [38, 16, 46, 50], [50, 97, 80, -24], [1, 48, 52, 60],
];

const BOOT_RACK: { kind: 'rain' | 'snow'; color: string; trim?: string }[] = [
  { kind: 'rain', color: '#ffd84d', trim: '#ffffff' },
  { kind: 'snow', color: '#d3c9ff', trim: '#231f54' },
  { kind: 'rain', color: '#ffffff', trim: '#ffd84d' },
  { kind: 'snow', color: '#8ec5ff', trim: '#231f54' },
  { kind: 'rain', color: '#7dcf78', trim: '#ffffff' },
];
// left %, top %, size px, turn deg
const BOOTS: [number, number, number, number][] = [
  [3, 15, 96, -18], [13, 80, 64, 24], [27, 9, 58, 14], [45, 6, 72, -26], [52, 86, 88, 12],
  [59, 11, 60, 30], [78, 88, 70, -14], [68, 92, 60, 16], [95, 84, 56, -32], [36, 90, 54, -8],
];

/** The things scattered behind each dog's name. All decoration: nothing here is read out. */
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
    // Boots drifting about the way beans do on Beans's page, over a trail of white paw prints.
    return (
      <div className="motif motif-boots" aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => {
          const x = 2 + i * 8;
          const y = 84 - i * 4.4 + Math.sin(i * 0.9) * 9 + (i % 2 ? 5 : -5);
          return (
            <span key={`p${i}`} className="print" style={{ left: `${x}%`, top: `${y}%`, rotate: `${62 + (i % 2 ? 14 : -14)}deg`, animationDelay: `${i * 0.14}s` }}>
              <Paw />
            </span>
          );
        })}
        {BOOTS.map(([left, top, size, turn], i) => (
          <span key={i} className="floater" style={{ left: `${left}%`, top: `${top}%`, width: size, rotate: `${turn}deg`, animationDelay: `${-i * 0.8}s` }}>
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
    <div className={`dog-page is-${id}`}>
      <section className="dog-hero">
        <Motif id={id} />
        <div className="dog-hero-in">
          <div className="dog-title">
            <h1 className="big">{dog.name}</h1>
            <p className="dog-line">{dog.tagline}</p>
            <LastSeen id={id} />
          </div>
          {/* The dog, labelled like a drawing in a field guide: each fact is a note with an arrow. */}
          <div className="specimen">
            <DogPortrait id={id} kind="page" />
            <dl className="notes">
              {dog.facts.map((fact) => (
                <div key={fact.label} className="note">
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                  <Doodle name="arrow" />
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="dog-photos">
        <h2 className="big">{PHOTOS_TITLE[id]}</h2>
        {photos.length ? <PhotoWall photos={photos} /> : <p className="empty">No photos of {dog.name} yet.</p>}
      </section>

      <Link href={`/${next.id}`} className={`dog-next is-${next.id}`}>
        <span className="big">{next.name} is next.</span>
        <DogPortrait id={next.id} kind="pack" alt="" />
      </Link>
    </div>
  );
}
