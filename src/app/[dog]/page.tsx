import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DogPage } from '../../components/DogPage';
import { DOGS, DOG_BY_ID, type DogId } from '../../data/dogs';

// One page per dog, built ahead of time. Anything else is a 404.
export const dynamicParams = false;
export const generateStaticParams = () => DOGS.map((dog) => ({ dog: dog.id }));

type Props = { params: Promise<{ dog: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const dog = DOG_BY_ID[(await params).dog as DogId];
  if (!dog) return {};
  return { title: dog.name, description: `${dog.name}. ${dog.tagline}`, alternates: { canonical: `/${dog.id}` } };
}

export default async function DogRoute({ params }: Props) {
  const id = (await params).dog as DogId;
  if (!DOG_BY_ID[id]) notFound();
  return <DogPage id={id} />;
}
