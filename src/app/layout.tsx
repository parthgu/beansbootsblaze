import type { Metadata, Viewport } from 'next';
import { Bagel_Fat_One, Gabarito } from 'next/font/google';
import { Glyph } from '../components/Glyph';
import { Nav } from '../components/Nav';
import { SoundBoard } from '../components/SoundBoard';
import { DOGS } from '../data/dogs';
import { SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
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
        <SoundBoard />
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <p>Made for three very good dogs.</p>
          {/* Each one barks in its own voice. */}
          <div className="footer-dogs">
            {DOGS.map((dog) => (
              <button key={dog.id} type="button" data-sfx={`bark:${dog.id}`} aria-label={`Hear ${dog.name}`}>
                <Glyph id={dog.id} />
              </button>
            ))}
          </div>
        </footer>
      </body>
    </html>
  );
}
