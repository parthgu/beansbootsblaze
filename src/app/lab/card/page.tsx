import { notFound } from 'next/navigation';
import { DogPortrait } from '../../../components/DogPortrait';
import { Doodle } from '../../../components/Doodle';
import { DOGS } from '../../../data/dogs';

// The picture that shows when the site is shared: 1200 by 630, drawn with the site's own
// lettering, doodles and portraits. `npm run card` photographs this page and saves it as
// src/app/opengraph-image.png. Only exists while developing.
export default function CardRoute() {
  if (process.env.NODE_ENV === 'production') notFound();
  return (
    <div className="share-card" data-card>
      <Doodle name="sun" className="sky-sun" />
      <p className="big">
        Beans, Boots
        <br />
        &amp; <span className="hl">Blaze</span>
      </p>
      <ul>
        {DOGS.map((dog) => (
          <li key={dog.id} className={`is-${dog.id}`}>
            <DogPortrait id={dog.id} kind="pack" alt="" />
          </li>
        ))}
      </ul>
    </div>
  );
}
