/**
 * Everything that makes each dog *that* dog lives in this file:
 * how the voxel model looks, how it behaves in the yard, and the words on its page.
 *
 * The looks are modelled on photos of the real dogs. The personalities (`mind`) are
 * guesses and are meant to be tuned until the yard feels like them.
 */

export type DogId = 'beans' | 'boots' | 'blaze';

export interface DogLook {
  /** Overall size. 1 is a medium dog. */
  scale: number;
  /** Body length in voxels (8 = stubby, 13 = long). */
  bodyLen: number;
  /** Leg length in voxels (3 = short, 5 = leggy). */
  legLen: number;
  coat: number;
  /** Colour of the patches, and how much of the coat they cover (0..1). */
  patch: number | null;
  patchAmount: number;
  patchSeed: number;
  /** Set false to keep patches off the head, e.g. for a solid mask over a white muzzle. */
  headPatches?: boolean;
  /** How jumbled the coat shading is: 0.04 for sleek, 0.1 for curls. */
  curl: number;
  /** A curly mop on top of the head. */
  tuft: boolean;
  chest: number | null;
  /** `full` runs under the belly, `bib` is a stripe down the front, `spot` is a small patch. */
  chestStyle: 'full' | 'bib' | 'spot';
  muzzle: number;
  /** A beard under the nose in a different colour. */
  chin: number | null;
  /** Sock colour, and how many voxels up the leg it goes. */
  socks: number | null;
  sockHeight: number;
  /** Front legs only, if they differ. */
  frontSockHeight?: number;
  eye: number;
  ear: 'floppy' | 'pointy' | 'folded';
  earColor: number;
  earInner: number;
  tail: 'curl' | 'plume' | 'whip' | 'nub';
  tailTip: number | null;
  /** A stripe running up the face. */
  blaze: number | null;
  /** Little eyebrow dots. */
  brows: number | null;
  nose: number;
  collar: number;
}

export interface DogMind {
  /** Top speed in yard units per second. */
  speed: number;
  /** 0..1, how slowly they tire. */
  stamina: number;
  /** 0..1, how hard a moving toy is to ignore. */
  toyDrive: number;
  /** 0..1, pulling power in a tug of war. */
  strength: number;
  /** 0..1, how likely they are to keep the toy instead of bringing it back. */
  keeper: number;
  /** 0..1, how much they have to say. */
  barky: number;
  /** 0..1, how often they start games with the others. */
  social: number;
  /** Seconds before they react to the doorbell. */
  reaction: number;
  /** Bark pitch in Hz: about 200 for a big dog, 600 for a small one. */
  voice: number;
}

export interface DogProfile {
  id: DogId;
  name: string;
  tagline: string;
  /** This dog's colour, after its real collar. Used across the site, and for its name tag in the park. */
  accent: string;
  /** A darker shade of the same, for the thick underside of letters and buttons in that colour. */
  deep: string;
  look: DogLook;
  mind: DogMind;
  /** What it says when it barks, in the park and on its own page. One is picked each time. */
  barks: string[];
  /** Facts shown on the dog's page. Fill in or delete freely. */
  facts: { label: string; value: string }[];
  /** ISO date, used to show ages on the photo timeline. Leave empty if unknown. */
  birthday: string;
}

export const DOGS: DogProfile[] = [
  {
    id: 'beans',
    name: 'Beans',
    tagline: 'The biggest of the three. Has not been told.',
    accent: '#5cc46b',
    deep: '#3a9a4b',
    barks: ['WOOF', 'BORK', 'WOOF!'],
    birthday: '',
    look: {
      scale: 1.12,
      bodyLen: 11,
      legLen: 5,
      coat: 0x2f2e35,
      patch: 0x403f49,
      patchAmount: 0.3,
      patchSeed: 7,
      curl: 0.1,
      tuft: true,
      chest: 0xe9e6e0,
      chestStyle: 'spot',
      muzzle: 0x2f2e35,
      chin: 0xb4b1b8,
      socks: null,
      sockHeight: 0,
      eye: 0xa86a2e,
      ear: 'floppy',
      earColor: 0x26252b,
      earInner: 0x26252b,
      tail: 'plume',
      tailTip: null,
      blaze: null,
      brows: null,
      nose: 0x0d0d10,
      collar: 0x7c9a5b,
    },
    mind: {
      speed: 46,
      stamina: 0.7,
      toyDrive: 0.85,
      strength: 0.95,
      keeper: 0.5,
      barky: 0.4,
      social: 0.8,
      reaction: 0.2,
      voice: 210,
    },
    facts: [
      { label: 'Size', value: 'Largest of the three' },
      { label: 'Coat', value: 'Black curls, one white spot on the chest' },
      { label: 'Eyes', value: 'Amber' },
    ],
  },
  {
    id: 'boots',
    name: 'Boots',
    tagline: 'Four white toes, worn like tiny boots.',
    accent: '#ff86b4',
    deep: '#e0558c',
    barks: ['ruff!', 'bark!', 'ruff!'],
    birthday: '',
    look: {
      scale: 0.92,
      bodyLen: 9,
      legLen: 4,
      coat: 0x36353d,
      patch: 0x585762,
      patchAmount: 0.4,
      patchSeed: 3,
      curl: 0.11,
      tuft: true,
      chest: 0xf2efe9,
      chestStyle: 'bib',
      muzzle: 0x36353d,
      chin: 0xf2efe9,
      socks: 0xf2efe9,
      sockHeight: 1,
      eye: 0x8a5426,
      ear: 'floppy',
      earColor: 0x2a2930,
      earInner: 0x2a2930,
      tail: 'curl',
      tailTip: null,
      blaze: null,
      brows: null,
      nose: 0x0d0d10,
      collar: 0xe8588f,
    },
    mind: {
      speed: 42,
      stamina: 0.6,
      toyDrive: 0.8,
      strength: 0.6,
      keeper: 0.6,
      barky: 0.6,
      social: 0.7,
      reaction: 0.12,
      voice: 340,
    },
    facts: [
      { label: 'Size', value: 'The middle one' },
      { label: 'Coat', value: 'Salt-and-pepper curls, white bib, white beard' },
      { label: 'Boots', value: 'Four, white, permanent' },
    ],
  },
  {
    id: 'blaze',
    name: 'Blaze',
    tagline: 'Smallest dog. Largest moustache.',
    accent: '#ff7a63',
    deep: '#de4a33',
    barks: ['yip!', 'arf!', 'yap!'],
    birthday: '',
    look: {
      scale: 0.8,
      bodyLen: 8,
      legLen: 3,
      coat: 0x27262c,
      patch: 0xf4efe6,
      patchAmount: 0.3,
      patchSeed: 11,
      headPatches: false,
      curl: 0.06,
      tuft: false,
      chest: 0xf4efe6,
      chestStyle: 'full',
      muzzle: 0xf4efe6,
      chin: null,
      socks: 0xf4efe6,
      sockHeight: 1,
      frontSockHeight: 3,
      eye: 0x5a3a1e,
      ear: 'floppy',
      earColor: 0x27262c,
      earInner: 0x27262c,
      tail: 'curl',
      tailTip: null,
      blaze: 0xdcd8d2,
      brows: null,
      nose: 0x0d0d10,
      collar: 0xd8262c,
    },
    mind: {
      speed: 48,
      stamina: 0.8,
      toyDrive: 0.9,
      strength: 0.35,
      keeper: 0.3,
      barky: 0.95,
      social: 0.9,
      reaction: 0.05,
      voice: 560,
    },
    facts: [
      { label: 'Size', value: 'Smallest of the three' },
      { label: 'Coat', value: 'Black and white, white front paws' },
      { label: 'Signature', value: 'The white moustache' },
    ],
  },
];

export const DOG_BY_ID = Object.fromEntries(DOGS.map((d) => [d.id, d])) as Record<DogId, DogProfile>;
