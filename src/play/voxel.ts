import * as THREE from 'three';

/** A small 3D grid of coloured cubes. Colours are 0xRRGGBB, -1 means empty. */
export class VoxelGrid {
  readonly data: Int32Array;

  constructor(
    readonly nx: number,
    readonly ny: number,
    readonly nz: number,
  ) {
    this.data = new Int32Array(nx * ny * nz).fill(-1);
  }

  private inside(x: number, y: number, z: number) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.nx && y < this.ny && z < this.nz;
  }

  get(x: number, y: number, z: number): number {
    return this.inside(x, y, z) ? this.data[x + this.nx * (y + this.ny * z)] : -1;
  }

  set(x: number, y: number, z: number, color: number | null) {
    if (this.inside(x, y, z)) this.data[x + this.nx * (y + this.ny * z)] = color ?? -1;
  }

  /** Fill an inclusive box. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number | null) {
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, z, color);
  }

  /** Fill an inclusive box but leave its 12 edges out, which reads as a soft, rounded block. */
  roundBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number) {
    const rx = x1 - x0 >= 2;
    const ry = y1 - y0 >= 2;
    const rz = z1 - z0 >= 2;
    for (let z = z0; z <= z1; z++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const ex = rx && (x === x0 || x === x1) ? 1 : 0;
          const ey = ry && (y === y0 || y === y1) ? 1 : 0;
          const ez = rz && (z === z0 || z === z1) ? 1 : 0;
          if (ex + ey + ez >= 2) continue;
          this.set(x, y, z, color);
        }
  }

  /** Recolour filled voxels. Return a colour to repaint, null to erase, undefined to keep. */
  paint(fn: (x: number, y: number, z: number, color: number) => number | null | undefined) {
    for (let z = 0; z < this.nz; z++)
      for (let y = 0; y < this.ny; y++)
        for (let x = 0; x < this.nx; x++) {
          const c = this.get(x, y, z);
          if (c < 0) continue;
          const next = fn(x, y, z, c);
          if (next !== undefined) this.set(x, y, z, next);
        }
  }
}

export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

// Each face: outward normal and its four corners, counter-clockwise seen from outside.
const FACES: { n: [number, number, number]; c: [number, number, number][] }[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const AO_LEVELS = [0.6, 0.76, 0.9, 1];

export interface VoxelMeshOptions {
  /** Pivot of the mesh, in voxel coordinates. */
  origin?: [number, number, number];
  /** World size of one voxel. */
  size?: number;
  /** Per-voxel brightness variation, 0..0.2. */
  jitter?: number;
  seed?: number;
  /** Bake soft contact shading into the corners. */
  ao?: boolean;
}

export function voxelGeometry(grid: VoxelGrid, opts: VoxelMeshOptions = {}): THREE.BufferGeometry {
  const [ox, oy, oz] = opts.origin ?? [0, 0, 0];
  const s = opts.size ?? 1;
  const jitter = opts.jitter ?? 0.05;
  const seed = opts.seed ?? 0;
  const ao = opts.ao ?? true;

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const color = new THREE.Color();
  const solid = (x: number, y: number, z: number) => grid.get(x, y, z) >= 0;

  for (let z = 0; z < grid.nz; z++)
    for (let y = 0; y < grid.ny; y++)
      for (let x = 0; x < grid.nx; x++) {
        const c = grid.get(x, y, z);
        if (c < 0) continue;
        color.setHex(c);
        color.multiplyScalar(1 + (hash3(x, y, z, seed) - 0.5) * 2 * jitter);

        for (const face of FACES) {
          const [nx, ny, nz] = face.n;
          if (solid(x + nx, y + ny, z + nz)) continue;

          const shade = [1, 1, 1, 1];
          if (ao) {
            for (let i = 0; i < 4; i++) {
              const cr = face.c[i];
              // Step outward along the two axes that lie in the face.
              const d: [number, number, number] = [cr[0] ? 1 : -1, cr[1] ? 1 : -1, cr[2] ? 1 : -1];
              const t: [number, number, number][] = [];
              for (let a = 0; a < 3; a++) {
                if (face.n[a] !== 0) continue;
                const step: [number, number, number] = [0, 0, 0];
                step[a] = d[a];
                t.push(step);
              }
              const bx = x + nx;
              const by = y + ny;
              const bz = z + nz;
              const s1 = solid(bx + t[0][0], by + t[0][1], bz + t[0][2]) ? 1 : 0;
              const s2 = solid(bx + t[1][0], by + t[1][1], bz + t[1][2]) ? 1 : 0;
              const cn = solid(bx + t[0][0] + t[1][0], by + t[0][1] + t[1][1], bz + t[0][2] + t[1][2]) ? 1 : 0;
              shade[i] = AO_LEVELS[s1 && s2 ? 0 : 3 - (s1 + s2 + cn)];
            }
          }

          // Split the quad along the diagonal that keeps the shading symmetric.
          const order = shade[0] + shade[2] >= shade[1] + shade[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
          for (const i of order) {
            const cr = face.c[i];
            pos.push((x + cr[0] - ox) * s, (y + cr[1] - oy) * s, (z + cr[2] - oz) * s);
            nor.push(nx, ny, nz);
            col.push(color.r * shade[i], color.g * shade[i], color.b * shade[i]);
          }
        }
      }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

let sharedMaterial: THREE.MeshLambertMaterial | null = null;
export function voxelMaterial(): THREE.MeshLambertMaterial {
  if (!sharedMaterial) sharedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  return sharedMaterial;
}

export function voxelMesh(grid: VoxelGrid, opts: VoxelMeshOptions = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(voxelGeometry(grid, opts), voxelMaterial());
  mesh.castShadow = true;
  return mesh;
}
