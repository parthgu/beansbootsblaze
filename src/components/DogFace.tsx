import type { DogId } from '../data/dogs';
import portraits from '../data/portraits.json';

const FILES = portraits as Record<string, { src: string; w: number; h: number }>;

/**
 * A dog's head, small, for wherever a name needs a face next to it. It is a photograph of
 * the park model (see `npm run portraits`), so it always matches the dog on the lawn.
 * Decoration only: the name is always written beside it.
 */
export function DogFace({ id, className }: { id: DogId; className?: string }) {
  const file = FILES[`${id}-face`];
  if (!file) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`face ${className ?? ''}`} src={file.src} alt="" width={file.w} height={file.h} decoding="async" />;
}
