import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';

// Photos and portraits are named after their contents, so a file never changes once it
// has a name. Browsers and the CDN can keep them for a year without ever asking again.
const FOREVER = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];

// Which dogs have a recording of their real bark in public/sounds. Worked out at build
// time so the page only asks for files that exist.
const BARKS = ['beans', 'boots', 'blaze'].filter((id) => existsSync(`public/sounds/${id}.mp3`));

const config: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BARKS: BARKS.join(',') },
  poweredByHeader: false,
  async headers() {
    return [
      // Only the image files. The /photos page itself must stay fresh.
      { source: '/photos/:file(.+\\.webp)', headers: FOREVER },
      { source: '/portraits/:file(.+\\.webp)', headers: FOREVER },
    ];
  },
};

export default config;
