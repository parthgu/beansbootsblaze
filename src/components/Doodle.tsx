/**
 * Felt-tip drawings: the sun, a cloud, an arrow, a heart. All drawn with the same pen as the
 * lettering (navy, three pixels, round ends) and never quite straight. Decoration only.
 */

const pen = { fill: 'none', stroke: 'var(--ink)', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ART = {
  sun: {
    box: '0 0 100 100',
    art: (
      <>
        <path d="M50 29c13-1 22 9 21 21s-10 21-22 20-20-9-20-21 9-19 21-20z" {...pen} fill="var(--sun)" />
        <path d="M50 6v10M81 18l-7 8M95 49l-11 1M82 81l-8-7M51 95l-1-11M19 83l7-8M5 51l11-1M17 19l8 7" {...pen} />
      </>
    ),
  },
  cloud: {
    box: '0 0 120 70',
    art: <path d="M27 60c-12 1-20-7-18-17 2-9 11-13 19-10 2-13 15-21 28-16 8 3 13 10 13 18 11-3 22 3 23 13 1 9-7 14-16 13-17-1-32 0-49-1z" {...pen} fill="var(--white)" />,
  },
  arrow: {
    box: '0 0 90 60',
    art: (
      <>
        <path d="M5 49C21 20 49 9 82 16" {...pen} />
        <path d="M66 5l17 11-14 14" {...pen} />
      </>
    ),
  },
  heart: {
    box: '0 0 60 56',
    art: <path d="M30 50C16 41 5 31 6 19 7 9 19 4 27 13l3 4 3-5c8-9 20-3 21 7 1 12-10 22-24 31z" {...pen} fill="var(--boots)" />,
  },
} as const;

export type DoodleName = keyof typeof ART;

export function Doodle({ name, className }: { name: DoodleName; className?: string }) {
  const { box, art } = ART[name];
  return (
    <svg className={`doodle ${className ?? ''}`} viewBox={box} aria-hidden="true">
      {art}
    </svg>
  );
}
