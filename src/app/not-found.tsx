import Link from 'next/link';
import { Icon } from '../components/Icon';

export default function NotFound() {
  return (
    <div className="lost">
      <Icon name="acorn" className="lost-acorn" />
      <h1 className="big">This page ran off.</h1>
      <p>Probably after a squirrel.</p>
      <Link href="/" className="key is-big">
        Back to the park
      </Link>
    </div>
  );
}
