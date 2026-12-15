import Link from 'next/link';
import { BlockWord, type BlockText } from '../components/BlockWord';
import { DogPortrait } from '../components/DogPortrait';
import { Hero } from '../components/Hero';
import { Latest } from '../components/Latest';
import { Sprite } from '../components/Sprite';
import { DOGS } from '../data/dogs';
import { BUTTERFLY, FLOWER, TUFT } from '../lib/sprites';

// What is growing on the lawn around them: [left %, top %, petal colour or null for grass].
// Kept clear of the names: a flower under a letter shows through the holes in it.
const LAWN: [number, number, string | null][] = [
  [3, 12, '#ffffff'], [9, 58, null], [16, 86, '#ffd25e'], [30, 6, null], [36, 70, '#ff9fb6'],
  [47, 14, '#c9b3ff'], [58, 90, null], [64, 8, '#ffd25e'], [75, 93, '#ffffff'], [83, 4, null],
  [90, 78, '#ff9fb6'], [96, 30, '#ffffff'],
];

export default function HomePage() {
  return (
    <>
      <Hero />
      <div className="fence" aria-hidden="true" />

      <section className="pack">
        <div className="bits" aria-hidden="true">
          {LAWN.map(([left, top, petal], i) =>
            petal ? (
              <Sprite key={i} art={FLOWER} style={{ left: `${left}%`, top: `${top}%`, '--petal': petal } as React.CSSProperties} />
            ) : (
              <Sprite key={i} art={TUFT} style={{ left: `${left}%`, top: `${top}%` }} />
            ),
          )}
          <span className="flip" style={{ left: '22%', top: '38%' }}>
            <Sprite art={BUTTERFLY[0]} />
            <Sprite art={BUTTERFLY[1]} />
          </span>
        </div>
        <h2 className="sr-only">The dogs</h2>
        <ul className="pack-list">
          {DOGS.map((dog) => (
            <li key={dog.id}>
              <Link href={`/${dog.id}`} className={`pack-dog is-${dog.id}`}>
                <DogPortrait id={dog.id} kind="pack" />
                <BlockWord text={dog.name.toUpperCase() as BlockText} />
                <h3 className="sr-only">{dog.name}</h3>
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
