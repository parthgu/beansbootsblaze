import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';

// Portraits are named after their contents, so a file never changes once it has a name.
// Browsers and the CDN can keep them for a year without ever asking again. (Photos are
// kept in a Blob store, which is told the same thing when each one is saved.)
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
      { source: '/portraits/:file(.+\\.webp)', headers: FOREVER },
    ];
  },
};

export default config;
