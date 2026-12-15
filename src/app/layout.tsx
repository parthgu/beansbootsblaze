import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Bagel_Fat_One, Gabarito } from 'next/font/google';
import { Glyph } from '../components/Glyph';
import { Nav } from '../components/Nav';
import { DOGS } from '../data/dogs';
import { MADE_BY, SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/dogs.css';

// Both fonts are downloaded at build time and served from this site, so there is no
// trip to Google and no jump when they swap in.
const display = Bagel_Fat_One({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Gabarito({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_BLURB,
  openGraph: { title: SITE_NAME, description: SITE_BLURB, siteName: SITE_NAME, type: 'website' },
};

export const viewport: Viewport = { themeColor: '#ffd74a', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <p>Made for three very good dogs.</p>
          <nav className="footer-dogs" aria-label="The dogs">
            {DOGS.map((dog) => (
              <Link key={dog.id} href={`/${dog.id}`}>
                <Glyph id={dog.id} />
                {dog.name}
              </Link>
            ))}
          </nav>
          {/* One in each bottom corner. */}
          <div className="footer-links">
            <span>
              Made by <a href={MADE_BY.url}>{MADE_BY.name}</a>
            </span>
            <Link href="/family">Add photos</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
