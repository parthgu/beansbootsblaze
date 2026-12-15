import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="lost">
      <h1>This page ran off after a squirrel.</h1>
      <Link href="/" className="button">
        Back to the yard
      </Link>
    </div>
  );
}
