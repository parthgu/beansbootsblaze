import type { Metadata } from 'next';
import { TakeDown, Uploader } from '../../components/Family';
import { whoIsThis } from '../../lib/family';
import { getPhotos } from '../../lib/photo-store';

export const metadata: Metadata = {
  title: 'Family',
  robots: { index: false, follow: false },
};

const OOPS: Record<string, string> = {
  stranger: 'That Google account is not on the family list.',
  again: 'Signing in did not finish. Have another go.',
};

/** Where family add photos and take them down. Everybody else sees a sign-in button. */
export default async function FamilyRoute({ searchParams }: { searchParams: Promise<{ oops?: string }> }) {
  const who = await whoIsThis();

  if (!who) {
    const oops = OOPS[(await searchParams).oops ?? ''];
    return (
      <div className="family-page is-door">
        <h1>Family only.</h1>
        {oops && (
          <p className="family-oops" role="alert">
            {oops}
          </p>
        )}
        {/* An ordinary link: it leaves the site for Google, so there is no page here to load ahead. */}
        <a href="/auth/google" className="button">
          Sign in with Google
        </a>
      </div>
    );
  }

  return (
    <div className="family-page">
      <header className="page-head">
        <h1>Add photos.</h1>
      </header>
      <Uploader />
      <TakeDown photos={await getPhotos()} />
      <form action="/auth/signout" method="post" className="family-out">
        <button type="submit" className="text-button">
          Sign out {who.name}
        </button>
      </form>
    </div>
  );
}
