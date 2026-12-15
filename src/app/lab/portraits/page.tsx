import { notFound } from 'next/navigation';
import { LabLoader } from '../../../components/LabLoader';

// Draws each dog's portrait so `npm run portraits` can save them as image files.
export default function PortraitsRoute() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LabLoader what="portraits" />;
}
