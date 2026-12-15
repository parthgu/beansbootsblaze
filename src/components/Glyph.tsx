import type { DogId } from '../data/dogs';

/**
 * Each dog's mark: a bean, a boot, a blaze. Wherever the site needs to say "this one is
 * Boots" without spelling it out (the navigation, the tag on a photo, a filter), it uses
 * one of these in that dog's colour.
 */
export function Glyph({ id, className }: { id: DogId; className?: string }) {
  return (
    <svg className={`glyph is-${id} ${className ?? ''}`} viewBox="0 0 24 24" aria-hidden="true">
      {id === 'beans' && (
        // A jelly bean, which is also a very fat comma.
        <path d="M14.6 2.6c4 .5 6.9 4 6.7 8.3-.3 6-4.9 10.6-10.5 10.5-4.3-.1-7.7-2.9-8-6.4-.2-2.6 1.6-4.5 3.9-4.4 2 .1 2.9 1.5 4.4 1.2 1.6-.3 1.4-2.3 1-4.2-.6-2.9.2-5.3 2.5-5Z" />
      )}
      {id === 'boots' && (
        // A wellington, seen from the side.
        <path d="M7.2 2.2h6.4c.8 0 1.4.6 1.4 1.4l-.3 8.2c0 1.2.8 1.9 2.3 2.3 3 .8 4.8 2.4 4.8 4.9v1.2c0 .9-.7 1.6-1.6 1.6H5.3c-.9 0-1.6-.7-1.6-1.6v-5.8c.8-3.6 1.3-6.9 1.1-10.8 0-.8.6-1.4 1.4-1.4Z" />
      )}
      {id === 'blaze' && (
        // A small flame.
        <path d="M12.9 1.6c.5 4.2 6.6 6.9 6.2 12.7-.3 4.5-3.5 7.7-7.3 7.7s-6.9-3-7.2-7.2c-.2-3.3 1.6-5 2.6-8 1.3 2.2 3.4 1.6 4.2-.6.5-1.4.9-3 1.5-4.6Z" />
      )}
    </svg>
  );
}
