import type { Metadata, Viewport } from 'next';
import { Shantell_Sans } from 'next/font/google';
import { Footer } from '../components/Footer';
import { Nav } from '../components/Nav';
import { SITE_BLURB, SITE_NAME, SITE_URL } from '../lib/site';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/photos.css';
import '../styles/dogs.css';

// One font for the whole site, written with a felt tip. It is downloaded at build time and
// served from this site, so there is no trip to Google and no jump when it swaps in. The two
// extra axes let it be drawn looser (INFM) and with its letters hopping (BNCE) for headings.
const hand = Shantell_Sans({ subsets: ['latin'], axes: ['BNCE', 'INFM'], variable: '--font-hand', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_BLURB,
  openGraph: { title: SITE_NAME, description: SITE_BLURB, siteName: SITE_NAME, type: 'website' },
};

export const viewport: Viewport = { themeColor: '#d3c9ff', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={hand.variable}>
      <body>
        <Nav />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
