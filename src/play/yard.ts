import * as THREE from 'three';
import { DOGS } from '../data/dogs';
import { VoxelGrid, voxelMesh, hash3 } from './voxel';

/**
 * The area dogs and toys can move in. X runs left to right, Z runs from the house toward the camera.
 * The meadow itself has no edges; these bounds are just "what fits on screen", and the
 * playground updates them whenever the window changes shape.
 */
export const YARD = { minX: -56, maxX: 56, minZ: -25, maxZ: 40 };
/** Where a dog stands to bark at the door. */
export const DOOR = { x: -31, z: -24 };
/** The doorbell button, on the wall beside the door. */
export const BELL = new THREE.Vector3(-24, 11, -29);
export const BOWL = { x: 0, z: -24 };
export const BEDS: Record<string, { x: number; z: number }> = {
  beans: { x: 11, z: -19 },
  boots: { x: 28, z: -20 },
  blaze: { x: 43, z: -18 },
};
/** The dog park's equipment. Positions are filled in by `arrange`, to suit the screen. */
export const PARK = {
  /** An agility tunnel lying left to right. `half` is half its length; `inner` and `outer` are half its inside and outside widths. */
  tunnel: { x: -36, z: 12, half: 9, inner: 5, outer: 7 },
  /** A hurdle the dogs jump along X. `half` is half the width of the bar. */
  hurdle: { x: 30, z: 14, half: 5.2 },
  pool: { x: 58, z: 3, r: 5.6 },
  sand: { x: -60, z: 2, r: 6.5 },
  hydrant: { x: -64, z: -16 },
  /** Where the squirrel sits, and the patch of grass under its tree. */
  squirrel: new THREE.Vector3(62, 16, -30),
  treeBase: { x: 62, z: -27 },
  /** The middle of the open lawn: where toys start, and where fetched ones are brought back to. */
  lawn: { x: 0, z: 20 },
};
/** The ground each thing in the park takes up (a centre and half-sizes), for checking the spacing. */
export const FOOTPRINTS: { name: string; x: number; z: number; hx: number; hz: number }[] = [];
/** Solid things to walk around rather than through. */
export const OBSTACLES: { x: number; z: number; r: number }[] = [];

/** The highest point of the house, which the camera keeps below the page heading. */
export const ROOF = new THREE.Vector3(-27, 33, -37);

const TILE = 4;
const GRASS_A = 0xb3e29a;
const GRASS_B = 0xa6da8c;
const PATH = 0xf6e3b8;
const LEAF = [0x8fd47c, 0x7cc76c, 0x9bdc86];

export interface Yard {
  group: THREE.Group;
  /** The glowing button, so it can pulse when pressed. */
  bell: THREE.Mesh;
  /** Arrange the house, beds and bowl to suit a play area this many units wide (half-width). */
  layout(halfWidth: number): void;
  /** Place the park equipment for a play area this wide and this deep (front edge Z). */
  arrange(halfWidth: number, depth: number): void;
  /** The depth (front edge Z) the full layout needs at this width. Call after `layout`. */
  depthWanted(halfWidth: number): number;
  squirrel: THREE.Object3D;
  /** The distant hills, and the top of the tallest one (before the group is moved). */
  hills: THREE.Group;
  hillTop: THREE.Vector3;
  /** The highest point of the house and of every tree. */
  tops: THREE.Vector3[];
}

function tree(scale: number, variant: number): THREE.Mesh {
  const g = new VoxelGrid(11, 17, 11);
  g.box(4, 0, 4, 6, 7, 6, 0xb07a4f);
  const puff = (x: number, y: number, z: number, r: number, i: number) =>
    g.roundBox(x - r, y - r + 1, z - r, x + r, y + r - 1, z + r, LEAF[(i + variant) % 3]);
  puff(5, 10, 5, 4, 0);
  puff(3 + (variant % 2) * 4, 9, 7, 3, 1);
  puff(7 - (variant % 2) * 4, 12, 4, 3, 2);
  puff(7, 9, 7 - (variant % 3), 2, 1);
  return voxelMesh(g, { origin: [5.5, 0, 5.5], size: 2 * scale, jitter: 0.04, seed: variant });
}

function bush(variant: number): THREE.Mesh {
  const g = new VoxelGrid(9, 5, 5);
  g.roundBox(0, 0, 0, 8, 3, 4, LEAF[variant % 3]);
  g.roundBox(2, 2, 1, 6, 4, 3, LEAF[(variant + 2) % 3]);
  const bloom = [0xff9fb6, 0xffd25e, 0xffffff][variant % 3];
  g.paint((x, y, z) => (hash3(x, y, z, 4 + variant) > 0.9 && y >= 2 ? bloom : undefined));
  return voxelMesh(g, { origin: [4.5, 0, 2.5], size: 2, jitter: 0.04, seed: variant });
}

const hillMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });

/** A rounded hill made of big blocks, for the far distance. */
function hill(rx: number, ry: number, rz: number, color: number, size = 7): THREE.Mesh {
  const nx = Math.ceil((rx * 2) / size);
  const ny = Math.ceil(ry / size);
  const nz = Math.ceil((rz * 2) / size);
  const g = new VoxelGrid(nx, ny, nz);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const dx = ((x + 0.5) * size - rx) / rx;
        const dy = ((y + 0.5) * size) / ry;
        const dz = ((z + 0.5) * size - rz) / rz;
        if (dx * dx + dy * dy + dz * dz <= 1) g.set(x, y, z, color);
      }
  const mesh = voxelMesh(g, { origin: [nx / 2, ny, nz / 2], size, jitter: 0.008, ao: false });
  // Unlit, so each hill is one soft shape rather than a staircase of shaded steps.
  mesh.material = hillMaterial;
  mesh.castShadow = false;
  return mesh;
}

export function buildYard(): Yard {
  const group = new THREE.Group();

  // --- The meadow: a checkerboard lawn that runs off every side of the screen
  //     and ends in a ragged crest at the back, where the land drops away.
  const nx = 130;
  const nz = 54;
  const zero = 18; // the row of tiles that sits at z = 0
  const ground = new VoxelGrid(nx, 1, nz);
  for (let x = 0; x < nx; x++) {
    const ragged = Math.round(1.6 + 1.5 * Math.sin(x * 0.33) + 1.2 * Math.sin(x * 0.12 + 1));
    for (let z = Math.max(0, ragged); z < nz; z++) ground.set(x, 0, z, (x + z) % 2 ? GRASS_A : GRASS_B);
  }
  const lawn = voxelMesh(ground, { origin: [nx / 2, 1, zero], size: TILE, jitter: 0.012, ao: false });
  lawn.castShadow = false;
  lawn.receiveShadow = true;
  group.add(lawn);

  // --- Rolling hills beyond the crest, paler the further away they are.
  const hills: [number, number, number, number, number, number, number][] = [
    // x, top, z, rx, ry, rz, colour
    [-190, -30, -170, 170, 70, 80, 0xc3e8ad],
    [170, -24, -190, 200, 80, 90, 0xc9ebb4],
    [-10, -44, -280, 230, 70, 90, 0xd8f1c6],
    [340, -52, -300, 200, 80, 90, 0xe2f4d2],
    [-370, -50, -290, 200, 80, 90, 0xe2f4d2],
  ];
  const hillGroup = new THREE.Group();
  for (const [x, top, z, rx, ry, rz, color] of hills) {
    const mesh = hill(rx, ry, rz, color);
    mesh.position.set(x, top, z);
    hillGroup.add(mesh);
  }
  group.add(hillGroup);

  // --- The house. Two-unit voxels: 22 wide, 11 tall, 6 deep, plus a pitched roof.
  const house = new THREE.Group();
  const hg = new VoxelGrid(24, 17, 9);
  const WALL = 0xfff6e6;
  const TRIM = 0xf3e4c8;
  const ROOF_A = 0x5b8fe8;
  const ROOF_B = 0x4a7bd3;
  hg.box(1, 0, 1, 22, 10, 7, WALL);
  hg.box(1, 0, 7, 22, 0, 7, TRIM);
  for (let r = 0; r < 5; r++) hg.box(0, 11 + r, r, 23, 11 + r, 8 - r, r % 2 ? ROOF_B : ROOF_A);
  // Door: recessed, with a frame and a knob.
  hg.box(7, 0, 7, 12, 8, 7, TRIM);
  hg.box(8, 0, 7, 11, 7, 7, null);
  hg.box(8, 0, 6, 11, 7, 6, 0xf27a8a);
  hg.box(9, 5, 6, 10, 6, 6, 0xffd9df);
  hg.set(11, 3, 6, 0xffcf4d);
  // Window with a flower box.
  hg.box(15, 4, 7, 20, 8, 7, TRIM);
  hg.box(16, 5, 7, 19, 7, 7, 0xbfe3ff);
  hg.box(16, 6, 7, 16, 7, 7, 0xe2f3ff);
  hg.box(15, 3, 8, 20, 3, 8, 0xc98a5a);
  for (let x = 15; x <= 20; x++) hg.set(x, 4, 8, [0xff8fa8, 0x7fcf7a, 0xffd25e][x % 3]);
  // Doorbell plate.
  hg.box(13, 5, 7, 13, 5, 7, 0xd8b56a);
  const houseMesh = voxelMesh(hg, { origin: [0, 0, 8], size: 2, jitter: 0.015 });
  houseMesh.receiveShadow = true;
  house.add(houseMesh);

  const bell = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.8), new THREE.MeshBasicMaterial({ color: 0xff5c5c }));
  bell.position.set(27, 11, 0.3);
  house.add(bell);

  const mat = new VoxelGrid(10, 1, 5);
  mat.box(0, 0, 0, 9, 0, 4, 0xf6c66a);
  mat.box(1, 0, 1, 8, 0, 3, 0xf9d98f);
  const matMesh = voxelMesh(mat, { origin: [5, 0, 0], jitter: 0.02, ao: false });
  matMesh.scale.y = 0.35;
  matMesh.position.set(20, 0, 0.5);
  matMesh.castShadow = false;
  matMesh.receiveShadow = true;
  house.add(matMesh);

  // A path wandering out from the door.
  const path = new VoxelGrid(4, 1, 7);
  for (let z = 0; z < 7; z++) for (let x = 0; x < 3; x++) if (!(z === 6 && x !== 1)) path.set(x + (z > 3 ? 1 : 0), 0, z, PATH);
  const pathMesh = voxelMesh(path, { origin: [1.5, 0, 0], size: TILE, jitter: 0.012, ao: false });
  pathMesh.scale.y = 0.03;
  pathMesh.position.set(20, 0.02, 6);
  pathMesh.castShadow = false;
  pathMesh.receiveShadow = true;
  house.add(pathMesh);
  // A short, straight version for when something stands where the long one would run.
  const stub = new VoxelGrid(3, 1, 2);
  stub.box(0, 0, 0, 2, 0, 1, PATH);
  const stubMesh = voxelMesh(stub, { origin: [1.5, 0, 0], size: TILE, jitter: 0.012, ao: false });
  stubMesh.scale.y = 0.03;
  stubMesh.position.set(20, 0.02, 6);
  stubMesh.castShadow = false;
  stubMesh.receiveShadow = true;
  stubMesh.visible = false;
  house.add(stubMesh);
  house.position.z = -29;
  group.add(house);

  // --- A stretch of picket fence behind the beds. Decoration, not a boundary.
  const pickets = new VoxelGrid(84, 9, 1);
  for (let x = 0; x < 84; x++) {
    if (x % 4 < 2) pickets.box(x, 0, 0, x, x % 4 === 0 ? 8 : 7, 0, 0xffffff);
    else {
      pickets.set(x, 2, 0, 0xf3f3f3);
      pickets.set(x, 5, 0, 0xf3f3f3);
    }
  }
  const fence = voxelMesh(pickets, { jitter: 0.01, ao: false });
  fence.position.set(-2, 0, -42);
  group.add(fence);

  // --- Trees and bushes frame the park rather than dotting it. The picket fence behind the
  //     beds is answered by a hedge behind the agility corner; the big trees stand in matching
  //     pairs along the crest and down both flanks, the tallest furthest out so that nothing
  //     tall sits under the page heading.
  const trees: [number, number, number][] = [
    // x, z, scale
    [-102, -48, 1.2], [102, -50, 1.25], [-128, -28, 1.1], [130, -30, 1.2],
    [-162, -52, 1.6], [166, -52, 1.6], [-200, -38, 1.3], [204, -36, 1.3],
    [-108, 12, 1.25], [106, 8, 1.3], [-154, 38, 1.45], [152, 36, 1.4],
  ];
  // The top of everything tall, so the camera can keep it all clear of the page heading.
  const tops: THREE.Vector3[] = [ROOF];
  trees.forEach(([x, z, scale], i) => {
    tops.push(new THREE.Vector3(x, 30 * scale, z));
    const mesh = tree(scale, i);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = (i % 4) * (Math.PI / 2);
    group.add(mesh);
  });
  const bushes: [number, number][] = [
    [-62, -41], [-81, -41], // the hedge, running on from the house
    [92, -41], // capping the end of the fence
    [-94, 28], [94, 26], [-138, 4], [140, 2], // at the feet of the flank trees
  ];
  bushes.forEach(([x, z], i) => {
    const mesh = bush(i);
    mesh.position.set(x, 0, z);
    group.add(mesh);
  });

  // --- Flowers and tufts of grass. The meadow outside the park is full of them; inside it
  //     there are only a few tufts, so toys are easy to see. The rest are planted: a border
  //     along the foot of the fence, beds against the front of the house, a ring round each tree.
  const deco = new VoxelGrid(360, 2, 150);
  const FLOWERS = [0xffffff, 0xffd25e, 0xff9fb6, 0xc9b3ff];
  const flower = (wx: number, wz: number, i: number) => {
    const x = Math.round(wx) + 180;
    const z = Math.round(wz) + 56;
    if (x < 1 || x > 358 || z < 1 || z > 148) return;
    deco.set(x, 0, z, 0x7cc76c);
    deco.set(x, 1, z, FLOWERS[i % 4]);
  };
  for (let i = 0; i < 380; i++) {
    const x = Math.floor(hash3(i, 0, 1, 9) * 356) + 2;
    const z = Math.floor(hash3(i, 0, 2, 9) * 146) + 2;
    const wx = x - 180;
    const wz = z - 56;
    const inPark = Math.abs(wx) < 84 && wz > -27;
    if (Math.abs(wx) < 84 && wz <= -27 && wz > -46) continue; // the house, the beds and the seat
    if (inPark) {
      if (hash3(i, 0, 3, 9) > 0.16) continue;
      deco.set(x, 0, z, 0x8fd47c);
      deco.set(x + 1, 0, z, 0x7cc76c);
      deco.set(x, 1, z, 0x8fd47c);
    } else if (hash3(i, 0, 4, 9) > 0.4) {
      flower(wx, wz, i);
    } else {
      deco.set(x, 0, z, 0x8fd47c);
      deco.set(x + 1, 0, z, 0x7cc76c);
      deco.set(x, 1, z, 0x8fd47c);
    }
  }
  for (let x = 1, i = 0; x <= 81; x += 4, i++) flower(x, -40, i); // along the fence
  for (let x = -49, i = 0; x <= -7; x += 3, i++) if (x < -40 || x > -21) flower(x, -27.5, i + 1); // against the house
  trees.forEach(([tx, tz, scale], t) => {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + t;
      flower(tx + Math.sin(a) * 7 * scale, tz + Math.cos(a) * 6 * scale, k + t);
    }
  });
  group.add(voxelMesh(deco, { origin: [180, 0, 56], jitter: 0.03, ao: false }));

  // --- The dog park: things to run through, jump over, dig in and splash about in.
  const prop = (grid: VoxelGrid, origin: [number, number, number], size: number) => {
    const mesh = voxelMesh(grid, { origin, size, jitter: 0.025 });
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Agility tunnel: a striped arch, open at both ends and big enough for the biggest dog.
  const tg = new VoxelGrid(9, 8, 7);
  for (let x = 0; x < 9; x++)
    for (let y = 0; y < 8; y++)
      for (let z = 0; z < 7; z++) {
        const wall = z === 0 || z === 6 || y === 7;
        const corner = y === 7 && (z === 0 || z === 6);
        if (wall && !corner) tg.set(x, y, z, x % 2 ? 0xffd25e : 0x5b8fe8);
      }
  const tunnel = prop(tg, [4.5, 0, 3.5], 2);

  // Hurdle: two posts and a striped bar.
  const hd = new VoxelGrid(1, 4, 9);
  hd.box(0, 0, 0, 0, 3, 0, 0xffffff);
  hd.box(0, 0, 8, 0, 3, 8, 0xffffff);
  hd.set(0, 3, 0, 0xff6b6b);
  hd.set(0, 3, 8, 0xff6b6b);
  for (let z = 1; z < 8; z++) hd.set(0, 2, z, z % 2 ? 0xff6b6b : 0xffffff);
  const hurdle = prop(hd, [0.5, 0, 4.5], 1.5);

  // Paddling pool.
  const pg = new VoxelGrid(8, 2, 8);
  for (let x = 0; x < 8; x++)
    for (let z = 0; z < 8; z++) {
      const d = Math.hypot(x - 3.5, z - 3.5);
      if (d > 4.1) continue;
      if (d > 2.9) {
        pg.set(x, 0, z, 0x4fc3c9);
        pg.set(x, 1, z, (x + z) % 3 === 0 ? 0xffffff : 0x4fc3c9);
      } else pg.set(x, 0, z, (x * 3 + z) % 5 === 0 ? 0xc4eef8 : 0x9fe0f2);
    }
  const pool = prop(pg, [4, 0, 4], 2);
  pool.scale.y = 0.6;

  // Sandpit.
  const sg = new VoxelGrid(8, 2, 8);
  sg.box(0, 0, 0, 7, 1, 7, 0xd9a066);
  sg.box(1, 1, 1, 6, 1, 6, null);
  sg.box(1, 0, 1, 6, 0, 6, 0xf4dfa8);
  sg.set(2, 1, 5, 0xf4dfa8);
  sg.set(5, 1, 2, 0xead28f);
  sg.set(4, 1, 4, 0xead28f);
  const sand = prop(sg, [4, 0, 4], 2);
  sand.scale.y = 0.4;

  // Fire hydrant.
  const fh = new VoxelGrid(3, 6, 3);
  fh.roundBox(0, 0, 0, 2, 4, 2, 0xe8483f);
  fh.box(0, 0, 0, 2, 0, 2, 0xc93a33);
  fh.paint((_x, y) => (y === 3 ? 0xffffff : undefined));
  fh.set(1, 5, 1, 0xc93a33);
  const hydrant = prop(fh, [1.5, 0, 1.5], 1.4);

  // A bench and a lamp post off to the side, and a sign by the path.
  const bg = new VoxelGrid(10, 5, 4);
  bg.box(1, 0, 0, 1, 1, 3, 0x6b5a52);
  bg.box(8, 0, 0, 8, 1, 3, 0x6b5a52);
  bg.box(0, 2, 1, 9, 2, 3, 0xd9a066);
  bg.box(0, 3, 0, 9, 4, 0, 0xc98a5a);
  const bench = prop(bg, [5, 0, 2], 1.3);
  const lg = new VoxelGrid(3, 13, 3);
  lg.box(1, 0, 1, 1, 9, 1, 0x6b5a52);
  lg.box(0, 10, 0, 2, 11, 2, 0xffe9a8);
  lg.box(0, 12, 0, 2, 12, 2, 0x6b5a52);
  const lamp = prop(lg, [1.5, 0, 1.5], 1.3);
  const sn = new VoxelGrid(9, 9, 1);
  sn.box(4, 0, 0, 4, 3, 0, 0xb07a4f);
  sn.box(0, 4, 0, 8, 8, 0, 0x5b8fe8);
  sn.box(3, 5, 0, 5, 5, 0, 0xffffff);
  for (const x of [2, 4, 6]) sn.set(x, 7, 0, 0xffffff);
  const sign = prop(sn, [4.5, 0, 0.5], 1.1);

  // The squirrel's tree, and the squirrel, who only shows up to cause trouble.
  const OAK_SCALE = 1.15;
  const oak = tree(OAK_SCALE, 0);
  const oakTop = new THREE.Vector3();
  group.add(oak);
  const sq = new VoxelGrid(3, 5, 5);
  sq.box(0, 0, 2, 2, 1, 3, 0xc97b3c);
  sq.box(0, 2, 3, 2, 3, 4, 0xc97b3c);
  sq.set(0, 3, 4, 0x2a2024);
  sq.set(2, 3, 4, 0x2a2024);
  sq.box(1, 1, 0, 1, 4, 1, 0xe0a060);
  sq.set(1, 0, 1, 0xe0a060);
  sq.box(0, 1, 4, 2, 1, 4, 0xf6e3c8);
  const squirrel = voxelMesh(sq, { origin: [1.5, 0, 2.5], size: 2, jitter: 0.03 });
  squirrel.visible = false;
  group.add(squirrel);

  // Half-sizes of what each piece takes up on the ground.
  const TUNNEL_HZ = PARK.tunnel.outer;
  const HURDLE_HZ = 7.2; // out to the far side of each post
  const POOL_R = 8.2; // the rim; PARK.pool.r is the water
  const SAND_H = 8;
  const GAP = 5; // the least clear grass between two pieces
  const LANE = 8; // …and between the tunnel and the bar, which a dog has to be able to run between

  /**
   * The plan. The home corner (house, bowl, beds, and the seat under the oak) runs along the
   * back. Everything else goes in two wings either side of an open lawn:
   *
   *   west wing, agility:   the tunnel at the back, the jumping bar in front of it
   *   east wing, dig & splash: the sandpit at the back by the seat, the pool and hydrant in front
   *
   * Each wing is two rows deep, spread out to suit the depth on offer, and the lawn is whatever
   * is left: the middle on a wide screen, the front on a tall one. When the screen is too
   * shallow for two rows (a short, wide window) the park becomes one row instead: the bar goes
   * in line with the tunnel on the far side of the path, and the pool at the foot of the beds.
   */
  /** Where the two wings stand for a park this wide, and how far back each can start. */
  const wings = (W: number) => {
    const t = PARK.tunnel;
    const bedEdge = Math.max(...beds.map((b) => (BEDS[b.id].z < -12 ? BEDS[b.id].x + b.w / 2 : -Infinity)));
    const frontBed = Math.max(...beds.map((b) => BEDS[b.id].z + 5));
    const xWest = -W + 8 + t.half; // room to line up between the tunnel and the edge of the screen
    const xEast = W - 5 - SAND_H;
    // The tunnel can sit right back only if it is clear of the crowd at the door…
    const clearOfDoor = xWest + t.half < DOOR.x - 12;
    // …and the sandpit only if it is clear of the beds.
    const topEast = xEast - SAND_H >= bedEdge + GAP - 0.5 ? YARD.minZ + 4 : Math.max(-13, frontBed) + GAP;
    return { xWest, xEast, clearOfDoor, topEast, frontBed };
  };

  /** How deep the play area has to be (its front edge Z) for both wings to fit two rows, with a strip of lawn to spare. */
  const depthWanted = (W: number) => {
    const { clearOfDoor, topEast } = wings(W);
    const west = (clearOfDoor ? YARD.minZ + 4 : -13) + 2 * TUNNEL_HZ + LANE + 2 * HURDLE_HZ + 1;
    const east = topEast + 2 * SAND_H + GAP + 2 * POOL_R + 5 - POOL_R;
    return Math.max(west, east) + 4;
  };

  const arrange = (W: number, D: number) => {
    OBSTACLES.length = 0;
    FOOTPRINTS.length = 0;
    const block = (x: number, z: number, r: number) => OBSTACLES.push({ x, z, r });
    const foot = (name: string, x: number, z: number, hx: number, hz: number) => FOOTPRINTS.push({ name, x, z, hx, hz });
    const t = PARK.tunnel;
    const { xWest, xEast, clearOfDoor, topEast, frontBed } = wings(W);
    // Otherwise it goes beyond the end of the path, or failing that, across a shortened path.
    const needWest = 2 * TUNNEL_HZ + LANE + 2 * HURDLE_HZ;
    const frontWest = D - 1;
    const topWest = clearOfDoor ? YARD.minZ + 4 : frontWest - 7 >= needWest ? 7 : -13;
    // The pool's rim may hang a little over the front edge; a dog only has to reach the middle.
    const frontEast = D - 5 + POOL_R;
    const needEast = 2 * SAND_H + GAP + 2 * POOL_R;
    const twoRows = frontWest - topWest >= needWest && frontEast - topEast >= needEast;

    // Two rows: put any spare depth into the gaps, keeping some lawn clear at the front.
    const rows = (top: number, front: number, need: number, hBack: number, hFront: number, gap: number): [number, number] => {
      const lawn = THREE.MathUtils.clamp(front - top - need, 0, D * 0.25);
      const spare = front - top - need - lawn;
      const back = top + hBack + spare * 0.3;
      return [back, back + hBack + gap + spare * 0.4 + hFront];
    };

    if (twoRows) {
      const [tz, hz] = rows(topWest, frontWest, needWest, TUNNEL_HZ, HURDLE_HZ, LANE);
      const [sz, pz] = rows(topEast, frontEast, needEast, SAND_H, POOL_R, GAP);
      t.x = xWest;
      t.z = tz;
      PARK.hurdle.x = xWest;
      PARK.hurdle.z = hz;
      PARK.sand.x = xEast;
      PARK.sand.z = sz;
      PARK.pool.x = xEast;
      PARK.pool.z = pz;
      // The hydrant stands beside the pool, on the lawn side.
      PARK.hydrant.x = xEast - POOL_R - GAP - 3;
      // …with room in front of it, which is where a dog stands to sniff it.
      PARK.hydrant.z = Math.min(pz + 1, D - 6);
      PARK.lawn.x = (xWest + 13 + PARK.hydrant.x - 2) / 2;
      PARK.lawn.z = D - 7;
    } else {
      // One row, left to right: tunnel, path, bar, beds, pool, sandpit. The tunnel and the bar
      // share a line, so they still make one course, with the path crossing between them.
      const back = THREE.MathUtils.clamp(-12 + (D - 1) * 0.3, -12, -9);
      t.x = xWest;
      t.z = back;
      PARK.hurdle.x = DOOR.x + 20;
      PARK.hurdle.z = back;
      PARK.sand.x = xEast;
      PARK.sand.z = YARD.minZ + 4 + SAND_H;
      // The pool sits at the front edge, clear of the beds; a dog only has to reach the middle.
      PARK.pool.x = xEast - SAND_H - GAP - 2 - POOL_R;
      PARK.pool.z = Math.min(D - 2.5, frontBed + GAP + POOL_R);
      // The hydrant stands at the kerb, where the path meets the lawn.
      PARK.hydrant.x = DOOR.x + 12;
      PARK.hydrant.z = Math.min(D - 6, 3);
      PARK.lawn.x = (PARK.hurdle.x + 13 + PARK.pool.x - POOL_R) / 2;
      PARK.lawn.z = Math.max(D - 6, (frontBed + D) / 2);
    }

    tunnel.position.set(t.x, 0, t.z);
    hurdle.position.set(PARK.hurdle.x, 0, PARK.hurdle.z);
    // Only the posts are solid; the bar is for jumping.
    for (const across of [-6, 6]) block(PARK.hurdle.x, PARK.hurdle.z + across, 0.5);
    pool.position.set(PARK.pool.x, 0, PARK.pool.z);
    sand.position.set(PARK.sand.x, 0, PARK.sand.z);
    hydrant.position.set(PARK.hydrant.x, 0, PARK.hydrant.z);
    block(PARK.hydrant.x, PARK.hydrant.z, 2);

    // The path runs out from the door to the lawn, and stops short of the tunnel if that is in the way.
    const onPath = t.x + t.half > DOOR.x - 8 && t.x - t.half < DOOR.x + 12 && t.z - t.outer < 7;
    pathMesh.visible = !onPath;
    stubMesh.visible = onPath;

    foot('tunnel', t.x, t.z, t.half, TUNNEL_HZ);
    foot('hurdle', PARK.hurdle.x, PARK.hurdle.z, 1, HURDLE_HZ);
    foot('pool', PARK.pool.x, PARK.pool.z, POOL_R, POOL_R);
    foot('sandpit', PARK.sand.x, PARK.sand.z, SAND_H, SAND_H);
    foot('hydrant', PARK.hydrant.x, PARK.hydrant.z, 2, 2);
    for (const b of beds) foot(b.id + ' bed', BEDS[b.id].x, BEDS[b.id].z, b.w / 2, 5);
    foot('bowl', BOWL.x, BOWL.z - 3, 2.5, 2.5);
    foot('doormat', DOOR.x, -22, 11, 3);
  };

  // --- Beds, one per dog in their colour, and a water bowl.
  const beds = DOGS.map((dog) => {
    const w = Math.round(dog.look.bodyLen * dog.look.scale) + 7;
    const bed = new VoxelGrid(w, 3, 10);
    bed.roundBox(0, 0, 0, w - 1, 2, 9, new THREE.Color(dog.accent).getHex());
    bed.box(2, 1, 2, w - 3, 2, 7, null);
    bed.box(2, 1, 2, w - 3, 1, 7, 0xfff6e6);
    bed.box(3, 2, 8, w - 4, 2, 9, null); // a dip at the front to step in over
    const mesh = voxelMesh(bed, { origin: [w / 2, 0, 5], jitter: 0.03 });
    mesh.receiveShadow = true;
    group.add(mesh);
    return { id: dog.id, mesh, w };
  });

  const bowl = new VoxelGrid(5, 2, 5);
  bowl.roundBox(0, 0, 0, 4, 1, 4, 0x5b8fe8);
  bowl.box(1, 1, 1, 3, 1, 3, 0xbfe3ff);
  const bowlMesh = voxelMesh(bowl, { origin: [2.5, 0, 2.5], jitter: 0.02 });
  group.add(bowlMesh);

  const lampTop = new THREE.Vector3();
  const layout = (halfWidth: number) => {
    // On a narrow screen the house slides partly out of view so the door stays reachable.
    const houseX = Math.max(-halfWidth - 14, -51);
    house.position.x = houseX;
    DOOR.x = houseX + 20;
    BELL.set(houseX + 27, 11, -29);
    ROOF.x = houseX + 24;

    // The water bowl sits against the house, under the window.
    BOWL.x = houseX + 45;
    BOWL.z = -23;
    bowlMesh.position.set(BOWL.x, 0, BOWL.z - 3);

    // The beds line up beside the house, evenly spaced, with the park sign standing behind the first.
    // Three in a row if there is room, otherwise two at the back and the smallest in front.
    const row = halfWidth >= houseX + 107;
    let x = houseX + 51;
    for (const bed of beds) {
      const spot = BEDS[bed.id];
      const last = bed === beds[beds.length - 1];
      if (last && !row) {
        spot.x = halfWidth - 3 - bed.w / 2;
        spot.z = -6;
      } else {
        spot.x = x + bed.w / 2;
        spot.z = -19;
        x += bed.w + 3;
      }
      bed.mesh.position.set(spot.x, 0, spot.z);
    }
    sign.position.set(houseX + 55, 0, -34);

    // The sitting area: a bench and its lamp under the squirrel's oak, looking out over the park.
    const oakX = halfWidth - 9;
    oak.position.set(oakX, 0, -38);
    oakTop.set(oakX, OAK_SCALE * 30, -38);
    squirrel.position.set(oakX - 1, 14.5, -30.2);
    PARK.squirrel.copy(squirrel.position).setY(18);
    PARK.treeBase.x = oakX - 1;
    PARK.treeBase.z = -27;
    bench.position.set(oakX - 16, 0, -34);
    lamp.position.set(oakX - 27, 0, -35);
    lampTop.set(oakX - 27, 17, -35);
  };
  layout(56);
  arrange(56, 40);

  tops.push(oakTop, lampTop);

  return { group, bell, layout, arrange, depthWanted, squirrel, tops, hills: hillGroup, hillTop: new THREE.Vector3(-10, -44, -280) };
}
