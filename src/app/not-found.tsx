import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="lost">
      <h1>This page ran off.</h1>
      <p className="lede">Probably after a squirrel.</p>
      <Link href="/" className="button">
        Back to the yard
      </Link>
    </div>
  );
}
