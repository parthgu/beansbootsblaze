/**
 * Every small picture on the site, drawn a pixel at a time.
 *
 * Each sprite is a list of rows. A dot is empty; any other character is looked up in the
 * sprite's `colors`. Values can be CSS variables, so one drawing can be recoloured from a
 * stylesheet. `Sprite.tsx` turns these into SVG.
 */

import type { DogId } from '../data/dogs';

export interface SpriteArt {
  rows: string[];
  colors: Record<string, string>;
}

const COAT = '#2f2e35';
const EAR = '#1f1e24';
const NOSE = '#0d0d10';
const WHITE = '#fffaf0';

/** The three of them, face on. Twelve pixels wide, so they stay readable at thumbnail size. */
export const FACES: Record<DogId, SpriteArt> = {
  // All black, a mop on top, amber eyes and a grey chin.
  beans: {
    rows: [
      '...kkkkkk...',
      '..kkkkkkkk..',
      '.ekkkkkkkke.',
      'eekkkkkkkkee',
      'eekwakkwakee',
      'eekkkkkkkkee',
      'eekkmnnmkkee',
      'eekmmmmmmkee',
      '.e.kggggk.e.',
      '....kggk....',
    ],
    colors: { k: COAT, e: EAR, a: '#d08a3a', w: WHITE, n: NOSE, m: '#45444f', g: '#b4b1b8' },
  },
  // Salt and pepper, with a white beard.
  boots: {
    rows: [
      '...kkskkk...',
      '..kskkkksk..',
      '.ekkkskkkke.',
      'eekskkkkskee',
      'eekwakkwakee',
      'eekkkkkkkkee',
      'eekkwnnwkkee',
      'eekwwwwwwkee',
      '.e.wwwwww.e.',
      '....wwww....',
    ],
    colors: { k: '#36353d', s: '#6a6976', e: '#232229', a: '#b8763a', w: WHITE, n: NOSE },
  },
  // Black mask, a white stripe up the forehead, and the moustache.
  blaze: {
    rows: [
      '...kkbbkk...',
      '..kkkbbkkk..',
      '.ekkkbbkkke.',
      'eekkkbbkkkee',
      'eekwabbwakee',
      'eekkwwwwkkee',
      'eekwwnnwwkee',
      'eewwwwwwwwee',
      '.e.wwppww.e.',
      '....wwww....',
    ],
    colors: { k: '#27262c', e: '#18171c', b: '#ece7de', a: '#8a5a30', w: WHITE, n: NOSE, p: '#f58aa6' },
  },
};

export const PAW: SpriteArt = {
  rows: [
    '..##.##..',
    '..##.##..',
    '##.....##',
    '##.###.##',
    '..#####..',
    '.#######.',
    '.#######.',
    '..##.##..',
  ],
  colors: { '#': 'currentColor' },
};

export const BONE: SpriteArt = {
  rows: [
    '.##......##.',
    '###......###',
    '.##########.',
    '.##########.',
    '###......###',
    '.##......##.',
  ],
  colors: { '#': 'currentColor' },
};

/** The same flowers that grow in the park. Recolour the petals with --petal. */
export const FLOWER: SpriteArt = {
  rows: ['.ppp.', 'ppypp', '.ppp.', '..g..', '.gg..', '..g..'],
  colors: { p: 'var(--petal, #ffffff)', y: '#ffd25e', g: '#5fae58' },
};

export const TUFT: SpriteArt = {
  rows: ['.g...g.', '.gg.gg.', 'ggggggg'],
  colors: { g: '#7cc76c' },
};

export const BUTTERFLY: SpriteArt[] = [
  {
    rows: ['ww...ww', 'www.www', '.wwkww.', 'www.www', 'ww...ww'],
    colors: { w: 'var(--wing, #ffd25e)', k: '#2f2e35' },
  },
  {
    rows: ['.w...w.', '.ww.ww.', '..wkw..', '.ww.ww.', '.w...w.'],
    colors: { w: 'var(--wing, #ffd25e)', k: '#2f2e35' },
  },
];

/** A jelly bean. Recolour with --bean. */
export const BEAN: SpriteArt = {
  rows: ['.########.', '##hh######', '#h########', '##########', '.###..###.'],
  colors: { '#': 'var(--bean, #58a85c)', h: 'rgb(255 255 255 / 0.55)' },
};

/** A wellington boot. Recolour with --boot and --sole. */
export const BOOT: SpriteArt = {
  rows: [
    '.tttt....',
    '.####....',
    '.#h##....',
    '.#h##....',
    '.####....',
    '.#####...',
    '.#######.',
    '.########',
    'sssssssss',
  ],
  colors: { '#': 'var(--boot, #ffd25e)', t: 'var(--sole, #fffaf0)', h: 'rgb(255 255 255 / 0.5)', s: 'var(--sole, #fffaf0)' },
};

/** A flame, in two frames, for flickering. */
export const FLAME: SpriteArt[] = [
  {
    rows: [
      '...r.....',
      '...rr....',
      '..rrr..r.',
      '..rror.r.',
      '.rroorrr.',
      '.rooyorr.',
      'rrooyyorr',
      'rroyyyorr',
      '.royyyor.',
      '..rooor..',
    ],
    colors: { r: 'var(--flame-out, #ff8a2a)', o: 'var(--flame-mid, #ffc23a)', y: 'var(--flame-in, #fff3b0)' },
  },
  {
    rows: [
      '.....r...',
      '....rr...',
      '.r..rrr..',
      '.r.rorr..',
      '.rrroorr.',
      '.rrooyor.',
      'rroyyoorr',
      'rroyyyorr',
      '.royyyor.',
      '..rooor..',
    ],
    colors: { r: 'var(--flame-out, #ff8a2a)', o: 'var(--flame-mid, #ffc23a)', y: 'var(--flame-in, #fff3b0)' },
  },
];

/** The squirrel from the tree, mid-escape. */
export const SQUIRREL: SpriteArt = {
  rows: [
    '.tt.......',
    'tttt...o.o',
    'tttt..oooo',
    'ttt...okoo',
    '.tt.oooooc',
    '.ttooooo..',
    '..ooooo...',
    '..oo.oo...',
  ],
  colors: { o: '#c97b3c', t: '#e0a060', k: '#2a2024', c: '#f6e3c8' },
};

// ---------- Icons ----------

const ICON = { '#': 'currentColor' };

export const ARROW_RIGHT: SpriteArt = {
  rows: ['...#...', '...##..', '######.', '#######', '######.', '...##..', '...#...'],
  colors: ICON,
};

export const CROSS: SpriteArt = {
  rows: ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
  colors: ICON,
};

export const SLIDERS: SpriteArt = {
  rows: ['..##.....', '#########', '..##.....', '.........', '.....##..', '#########', '.....##..'],
  colors: ICON,
};

export const SPEAKER_ON: SpriteArt = {
  rows: ['...#...#.', '..##....#', '####.#..#', '####..#.#', '####.#..#', '..##....#', '...#...#.'],
  colors: ICON,
};

export const SPEAKER_OFF: SpriteArt = {
  rows: ['...#.....', '..##.#..#', '####..##.', '####..##.', '####.#..#', '..##.....', '...#.....'],
  colors: ICON,
};
