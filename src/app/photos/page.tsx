import type { Metadata } from 'next';
import { Photos } from '../../components/PhotosPage';
import { getPhotos } from '../../lib/photo-store';

export const metadata: Metadata = {
  title: 'Photos',
  description: 'Every photo of Beans, Boots and Blaze. Pick a dog, or two, or let them fetch you one.',
  alternates: { canonical: '/photos' },
};

export default async function PhotosRoute() {
  return <Photos photos={await getPhotos()} />;
}
