import { hash } from '../lib/bento';

/**
 * The dogs' names, built out of the same blocks as the dogs.
 *
 * This is the site's lettering rather than a font: only the letters their names need are
 * drawn. Each letter is a slab seen slightly from above, with a lighter block here and
 * there the way the voxel coats are mottled. Colours come from CSS (`--face`, `--lit`,
 * `--side`), and one cell is `--cell` wide.
 */

const ROWS = 7;
/** How far the slab sticks out towards you, in cells. */
const DEPTH = 1;

const GLYPHS: Record<string, string[]> = {
  B: ['#####.', '##..##', '##..##', '#####.', '##..##', '##..##', '#####.'],
  E: ['######', '##....', '##....', '#####.', '##....', '##....', '######'],
  A: ['.####.', '##..##', '##..##', '######', '##..##', '##..##', '##..##'],
  N: ['##..##', '###.##', '######', '######', '##.###', '##..##', '##..##'],
  S: ['.#####', '##....', '##....', '.####.', '....##', '....##', '#####.'],
  O: ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  T: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '######'],
  Z: ['######', '....##', '...##.', '..##..', '.##...', '##....', '######'],
  '&': ['.###...', '##.##..', '##.##..', '.###...', '##.##.#', '##..##.', '.###.##'],
};

export type BlockText = 'BEANS' | 'BOOTS' | 'BLAZE' | '&';

interface Props {
  text: BlockText;
  className?: string;
}

const cells = (glyph: string[], pick: (x: number, y: number) => boolean) => {
  let d = '';
  glyph.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === '#' && pick(x, y)) d += `M${x} ${y}h1v1h-1z`;
  });
  return d;
};

export function BlockWord({ text, className }: Props) {
  let at = 0;
  const letters = [...text].map((ch, i) => {
    const glyph = GLYPHS[ch];
    const x = at;
    at += glyph[0].length + 1;
    return { ch, glyph, x, i };
  });
  const width = at - 1;

  return (
    <svg
      className={`block-word ${className ?? ''}`}
      viewBox={`0 0 ${width} ${ROWS + DEPTH}`}
      style={{ '--w': width } as React.CSSProperties}
      aria-hidden="true"
    >
      {letters.map(({ ch, glyph, x, i }) => {
        const all = cells(glyph, () => true);
        return (
          <g key={i} transform={`translate(${x} 0)`}>
            <g className="block-letter" style={{ '--i': i } as React.CSSProperties}>
              <path className="block-side" d={all} transform={`translate(0 ${DEPTH})`} />
              <path className="block-face" d={all} />
              <path className="block-lit" d={cells(glyph, (cx, cy) => hash(`${text}${i}:${cx},${cy}`) % 100 < 24)} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
