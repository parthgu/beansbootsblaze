import Link from 'next/link';
import { Sprite } from '../components/Sprite';
import { PAW, SQUIRREL } from '../lib/sprites';

export default function NotFound() {
  return (
    <div className="lost">
      <h1>This page ran off.</h1>
      <p>Probably after a squirrel.</p>
      <Link href="/" className="button">
        Back to the park
      </Link>
      <div className="lost-trail" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <Sprite key={i} art={PAW} />
        ))}
        <Sprite art={SQUIRREL} className="squirrel" />
      </div>
    </div>
  );
}
