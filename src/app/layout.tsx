import type { Metadata, Viewport } from 'next';
import { Pixelify_Sans, Zen_Maru_Gothic } from 'next/font/google';
import Link from 'next/link';
import { Nav } from '../components/Nav';
import { Sprite } from '../components/Sprite';
import { DOGS } from '../data/dogs';
import { SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
import { FACES, FLOWER, TUFT } from '../lib/sprites';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/dogs.css';

// Both fonts are downloaded at build time and served from this site, so there is no
// trip to Google and no jump when they swap in. Headings and buttons are set in a pixel
// face, to match the blocks; anything longer than a line is in a soft rounded one.
const display = Pixelify_Sans({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Zen_Maru_Gothic({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_BLURB,
  openGraph: { title: SITE_NAME, description: SITE_BLURB, siteName: SITE_NAME, type: 'website' },
};

export const viewport: Viewport = { themeColor: '#bfe4ff', viewportFit: 'cover' };

// The flower bed along the bottom of every page: what grows where, left to right.
const BED = ['#ffffff', null, '#ff9fb6', '#ffd25e', null, '#c9b3ff', '#ffffff', null, '#ffd25e', '#ff9fb6', null, '#ffffff', '#c9b3ff', null, '#ffd25e'];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <div className="footer-bed" aria-hidden="true">
            {BED.map((petal, i) =>
              petal ? <Sprite key={i} art={FLOWER} style={{ '--petal': petal } as React.CSSProperties} /> : <Sprite key={i} art={TUFT} />,
            )}
          </div>
          <div className="footer-row">
            <p>Made for three very good dogs.</p>
            <div className="footer-faces">
              {DOGS.map((dog) => (
                <Link key={dog.id} href={`/${dog.id}`}>
                  <Sprite art={FACES[dog.id]} label={dog.name} />
                </Link>
              ))}
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
