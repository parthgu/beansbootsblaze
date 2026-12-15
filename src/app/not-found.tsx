import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="lost">
      <h1 className="toy">This page ran off.</h1>
      <p>Probably after a squirrel.</p>
      <Link href="/" className="button">
        Back to the yard
      </Link>
    </div>
  );
}
