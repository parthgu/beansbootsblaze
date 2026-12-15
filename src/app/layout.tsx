import type { Metadata, Viewport } from 'next';
import { DynaPuff, Figtree } from 'next/font/google';
import { Nav } from '../components/Nav';
import { Paw } from '../components/Paw';
import { SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/dogs.css';

// Both fonts are downloaded at build time and served from this site, so there is no
// trip to Google and no jump when they swap in.
const display = DynaPuff({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_BLURB,
  openGraph: { title: SITE_NAME, description: SITE_BLURB, siteName: SITE_NAME, type: 'website' },
};

export const viewport: Viewport = { themeColor: '#fce8ef', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <Nav />
        <main>{children}</main>
        <footer className="footer">
          <Paw />
          <p>Made for three very good dogs.</p>
        </footer>
      </body>
    </html>
  );
}
