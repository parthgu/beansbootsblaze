import type { SpriteArt } from '../lib/sprites';

interface Props {
  art: SpriteArt;
  className?: string;
  style?: React.CSSProperties;
  /** Leave empty for decoration. Give it words when the picture is the only label. */
  label?: string;
}

/**
 * Draws one sprite. Each of its pixels comes out `--sp` wide (the site's block size unless
 * a stylesheet says otherwise), so every drawing sits on the same grid as everything else.
 */
export function Sprite({ art, className, style, label }: Props) {
  const cols = Math.max(...art.rows.map((row) => row.length));
  const rows = art.rows.length;

  // One path per colour, with each run of pixels drawn as a single bar.
  const paths = new Map<string, string>();
  art.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      if (ch !== '.') paths.set(ch, `${paths.get(ch) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });

  return (
    <svg
      className={`sprite ${className ?? ''}`}
      viewBox={`0 0 ${cols} ${rows}`}
      style={{ '--w': cols, ...style } as React.CSSProperties}
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {[...paths].map(([ch, d]) => (
        <path key={ch} d={d} fill={art.colors[ch]} />
      ))}
    </svg>
  );
}
