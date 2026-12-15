import { notFound } from 'next/navigation';
import { BlockWord } from '../../../components/BlockWord';
import { Sprite } from '../../../components/Sprite';
import * as SPRITES from '../../../lib/sprites';

// Every sprite and every block letter on one sheet, for drawing and checking them.
// Only exists while developing.
export default function KitRoute() {
  if (process.env.NODE_ENV === 'production') notFound();
  const all = Object.entries(SPRITES).flatMap(([name, value]) =>
    'rows' in value
      ? [{ name, art: value }]
      : Array.isArray(value)
        ? value.map((art, i) => ({ name: `${name} ${i + 1}`, art }))
        : Object.entries(value).map(([key, art]) => ({ name: `${name} ${key}`, art })),
  );
  return (
    <div style={{ padding: '7rem 2rem 4rem', display: 'grid', gap: '3rem' }}>
      <div style={{ '--cell': '14px', display: 'flex', flexWrap: 'wrap', gap: '28px 42px' } as React.CSSProperties}>
        <BlockWord text="BEANS" className="is-beans" />
        <BlockWord text="BOOTS" className="is-boots" />
        <BlockWord text="&" className="is-and" />
        <BlockWord text="BLAZE" className="is-blaze" />
      </div>
      <div style={{ '--sp': '8px', display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '2rem', color: 'var(--ink)' } as React.CSSProperties}>
        {all.map(({ name, art }) => (
          <figure key={name} style={{ margin: 0, display: 'grid', gap: '0.5rem', fontFamily: 'var(--display)' }}>
            <Sprite art={art} />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
      <div style={{ '--sp': '2px', display: 'flex', gap: '1rem', padding: '1rem', background: 'var(--cream)', width: 'fit-content' } as React.CSSProperties}>
        {Object.values(SPRITES.FACES).map((art, i) => (
          <Sprite key={i} art={art} />
        ))}
      </div>
    </div>
  );
}
