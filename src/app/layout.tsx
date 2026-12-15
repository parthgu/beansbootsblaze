import type { Metadata, Viewport } from 'next';
import { Bagel_Fat_One, Nunito } from 'next/font/google';
import { Footer } from '../components/Footer';
import { Nav } from '../components/Nav';
import { DOGS } from '../data/dogs';
import { SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/dogs.css';

// Both fonts are downloaded at build time and served from this site, so there is no
// trip to Google and no jump when they swap in.
const display = Bagel_Fat_One({ weight: '400', subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Nunito({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

// Each dog's colours as CSS variables named after it (--beans and --beans-deep, and so on),
// so they are written down once, in src/data/dogs.ts.
const DOG_COLOURS = Object.fromEntries(
  DOGS.flatMap((dog) => [
    [`--${dog.id}`, dog.accent],
    [`--${dog.id}-deep`, dog.deep],
  ]),
) as React.CSSProperties;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_BLURB,
  openGraph: { title: SITE_NAME, description: SITE_BLURB, siteName: SITE_NAME, type: 'website' },
};

export const viewport: Viewport = { themeColor: '#6ec1ff', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} style={DOG_COLOURS}>
      <body>
        <Nav />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
