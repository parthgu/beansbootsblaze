import type { Metadata } from 'next';
import { Photos } from '../../components/PhotosPage';

export const metadata: Metadata = {
  title: 'Photos',
  description: 'Every photo of Beans, Boots and Blaze. Pick a dog, or two, or let them fetch you one.',
  alternates: { canonical: '/photos' },
};

export default function PhotosRoute() {
  return <Photos />;
}
