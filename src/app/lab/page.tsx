import { notFound } from 'next/navigation';
import { LabLoader } from '../../components/LabLoader';

// Every dog in every pose, for tuning the models. Only exists while developing.
export default function LabRoute() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LabLoader what="poses" />;
}
