import type { MetadataRoute } from 'next';
import { DOGS } from '../data/dogs';
import { SITE_URL } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/photos', ...DOGS.map((dog) => `/${dog.id}`)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
