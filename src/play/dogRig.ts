import * as THREE from 'three';
import type { DogLook } from '../data/dogs';
import { VoxelGrid, voxelMesh, hash3 } from './voxel';

/**
 * The pose a dog is easing toward. Angles are radians, measured in the world
 * (so `legF: 0` is always a vertical front leg, whatever the body is doing).
 */
export interface Pose {
  /** Height of the rear hips above the ground, in voxels. */
  y: number;
  /** Body pitch. Positive lifts the front. */
  pitch: number;
  roll: number;
  /** Front and rear leg angles. Positive swings the paws forward. */
  legF: number;
  legR: number;
  headPitch: number;
  headYaw: number;
  headTilt: number;
  /** Extra head height, negative lowers it. */
  headY: number;
  /** 0 relaxed, 1 perked or flying. */
  ear: number;
  /** -1 tucked, 0 neutral, 1 high. */
  tail: number;
  /** 1 open, 0 shut. */
  eyes: number;
  /** 0 mouth closed, 1 tongue out. */
  tongue: number;
}

const POSE_KEYS: (keyof Pose)[] = [
  'y', 'pitch', 'roll', 'legF', 'legR', 'headPitch', 'headYaw', 'headTilt', 'headY', 'ear', 'tail', 'eyes', 'tongue',
];

/** The two centre columns of the body. */
const x_is_mid = (x: number) => x === 2 || x === 3;

const BODY_W = 6;
const BODY_H = 5;
const HEAD_W = 8;
const HEAD_H = 7;
const HEAD_D = 6;

export class DogRig {
  /** Position this on the ground; rotate around Y to face somewhere. */
  readonly root = new THREE.Group();
  /** A point in front of the mouth, for carrying toys. */
  readonly mouth = new THREE.Object3D();
  /** A point above the head, for speech bubbles. */
  readonly crown = new THREE.Object3D();

  readonly legLen: number;
  readonly hipDist: number;
  readonly scale: number;
  /** Distance from the middle of the dog to the tip of its nose, in world units. */
  readonly reach: number;

  readonly pose: Pose;
  readonly target: Pose;

  // Things layered on top of the pose every frame.
  gaitPhase = 0;
  /** 0 standing still … 1 full stride. */
  gaitAmp = 0;
  /** 0 trot … 1 gallop. */
  gallop = 0;
  /** Tail wag strength 0..1 and speed in Hz. */
  wag = 0.2;
  wagHz = 2.5;
  private wagPhase = Math.random() * 6;
  /** Fast side-to-side head shake, 0..1. */
  shake = 0;
  /** Extra lift off the ground, in voxels. */
  air = 0;
  /** Rear leg scratching, 0..1. */
  scratch = 0;
  /** Panting, 0..1 (drives the tongue bob and a breathing bounce). */
  pant = 0;

  private body = new THREE.Group();
  private head = new THREE.Group();
  private tail = new THREE.Group();
  private legs: THREE.Group[] = [];
  private ears: THREE.Group[] = [];
  private eyes: THREE.Mesh[] = [];
  private tongue: THREE.Mesh;
  private time = Math.random() * 10;
  private blinkAt = 1 + Math.random() * 3;
  private blink = 0;
  private earStyle: DogLook['ear'];
  private tailStyle: DogLook['tail'];

  constructor(look: DogLook, seed = 1, size = 1) {
    this.scale = look.scale * size;
    this.legLen = look.legLen;
    this.hipDist = look.bodyLen - 3;
    this.reach = (this.hipDist / 2 + 1.5 + HEAD_D + 1.6) * this.scale;
    this.earStyle = look.ear;
    this.tailStyle = look.tail;

    const L = look.bodyLen;
    const inner = new THREE.Group();
    inner.scale.setScalar(this.scale);
    this.root.add(inner);
    inner.add(this.body);

    // --- Body. Its pivot sits at the rear hips so sitting and bowing hinge naturally.
    const bodyGrid = new VoxelGrid(BODY_W, BODY_H, L);
    bodyGrid.roundBox(0, 0, 0, BODY_W - 1, BODY_H - 1, L - 1, look.coat);
    const blobs = makeBlobs(look.patchSeed, look.patchAmount, BODY_W, BODY_H, L);
    const mid = x_is_mid;
    const inChest = (x: number, y: number, z: number) => {
      if (look.chestStyle === 'full') return y === 0 || (z >= L - 3 && y <= 2) || (z >= L - 2 && y <= 3);
      if (look.chestStyle === 'bib') return mid(x) && ((z >= L - 2 && y <= 3) || (y === 0 && z >= L - 4));
      return mid(x) && z === L - 1 && y >= 1 && y <= 2;
    };
    bodyGrid.paint((x, y, z) => {
      if (look.chest !== null && inChest(x, y, z)) return look.chest;
      if (look.patch !== null && inBlobs(blobs, x, y, z)) return look.patch;
      return undefined;
    });
    this.body.add(voxelMesh(bodyGrid, { origin: [BODY_W / 2, 1, 1.5], seed, jitter: look.curl }));

    // Collar: a band just behind the head, with a little tag.
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(BODY_W + 0.5, BODY_H + 0.5, 1),
      new THREE.MeshLambertMaterial({ color: look.collar }),
    );
    collar.position.set(0, BODY_H / 2 - 1, L - 3.1);
    collar.castShadow = true;
    this.body.add(collar);

    // --- Legs, pivoting at the hip. Order: front-left, front-right, rear-left, rear-right.
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const side = i % 2 === 0 ? -1 : 1;
      const g = new VoxelGrid(2, look.legLen, 3);
      g.box(0, 0, 0, 1, look.legLen - 1, 1, look.coat);
      g.box(0, 0, 2, 1, 0, 2, look.coat); // toes
      if (look.socks !== null) {
        const socks = look.socks;
        const height = front ? (look.frontSockHeight ?? look.sockHeight) : look.sockHeight;
        g.paint((_x, y) => (y < height ? socks : undefined));
      }
      const leg = new THREE.Group();
      leg.add(voxelMesh(g, { origin: [1, look.legLen, 1], seed: seed + i + 1, jitter: look.curl }));
      leg.position.set(side * 1.9, 0, front ? this.hipDist : 0);
      this.body.add(leg);
      this.legs.push(leg);
    }

    // --- Tail.
    const tailCells: [number, number][] = {
      curl: [[0, 0], [1, -1], [2, -1], [3, 0]],
      plume: [[0, 0], [1, -1], [2, -2], [3, -2], [4, -1], [2, -1], [3, -1]],
      whip: [[0, 0], [0, -1], [1, -2], [1, -3], [2, -4]],
      nub: [[0, 0], [1, 0]],
    }[look.tail] as [number, number][];
    const tg = new VoxelGrid(2, 6, 6);
    tailCells.forEach(([y, z], i) => {
      const tip = look.tailTip !== null && i >= tailCells.length - (look.tail === 'plume' ? 3 : 1);
      tg.box(0, y, 5 + z, 1, y, 5 + z, tip ? look.tailTip! : look.coat);
    });
    this.tail.add(voxelMesh(tg, { origin: [1, 0, 6], seed: seed + 9, jitter: look.curl }));
    this.tail.position.set(0, BODY_H - 2.2, -1.2);
    this.body.add(this.tail);

    // --- Head, pivoting at the neck.
    const hg = new VoxelGrid(HEAD_W, HEAD_H + 1, HEAD_D + 2);
    hg.roundBox(0, 0, 0, HEAD_W - 1, HEAD_H - 1, HEAD_D - 1, look.coat);
    if (look.tuft) {
      hg.box(2, HEAD_H, 1, 5, HEAD_H, 4, look.coat);
      hg.box(1, HEAD_H, 2, 6, HEAD_H, 3, look.coat);
    }
    hg.box(2, 0, HEAD_D, 5, 2, HEAD_D + 1, look.muzzle); // snout
    hg.set(2, 2, HEAD_D + 1, null);
    hg.set(5, 2, HEAD_D + 1, null);
    const headBlobs = makeBlobs(look.patchSeed + 5, look.patchAmount * 0.8, HEAD_W, HEAD_H, HEAD_D);
    hg.paint((x, y, z, c) => {
      if (z >= HEAD_D) return undefined;
      const front = z === HEAD_D - 1;
      if (front && y <= 2 && x >= 1 && x <= 6) return look.muzzle;
      if (look.blaze !== null && (x === 3 || x === 4) && (front || y === HEAD_H - 1) && z >= 2) return look.blaze;
      if (look.brows !== null && front && y === 5 && (x === 1 || x === 2 || x === 5 || x === 6)) return look.brows;
      if (look.patch !== null && look.headPatches !== false && c === look.coat && inBlobs(headBlobs, x, y, z)) return look.patch;
      return undefined;
    });
    if (look.chin !== null) {
      hg.box(2, 0, HEAD_D, 5, 0, HEAD_D + 1, look.chin);
      hg.box(2, 0, HEAD_D - 1, 5, 0, HEAD_D - 1, look.chin);
    }
    hg.box(3, 2, HEAD_D + 1, 4, 2, HEAD_D + 1, look.nose);
    this.head.add(voxelMesh(hg, { origin: [HEAD_W / 2, 1.5, 1], seed: seed + 20, jitter: look.curl }));
    this.head.rotation.order = 'YXZ';
    this.body.add(this.head);

    // Eyes are separate so they can blink.
    // A coloured iris with a dark pupil, so the eyes still read on a black coat.
    const eyeMat = new THREE.MeshBasicMaterial({ color: look.eye });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0a0c });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 0.3), eyeMat);
      eye.position.set(side * 2.5, 2.5, HEAD_D - 1 + 0.1);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 0.1), pupilMat);
      pupil.position.set(0, 0, 0.17);
      eye.add(pupil);
      const glint = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.1), glintMat);
      glint.position.set(-0.4, 0.4, 0.22);
      eye.add(glint);
      this.head.add(eye);
      this.eyes.push(eye);
    }

    // Tongue, hidden unless panting.
    this.tongue = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.5, 1.6),
      new THREE.MeshLambertMaterial({ color: 0xf07f95 }),
    );
    this.tongue.position.set(0, -1.55, HEAD_D + 0.4);
    this.head.add(this.tongue);

    // Ears.
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      if (look.ear === 'floppy') {
        const g = new VoxelGrid(2, 5, 4);
        g.roundBox(0, 0, 0, 1, 4, 3, look.earColor);
        g.box(0, 3, 0, 1, 4, 3, look.earColor);
        ear.add(voxelMesh(g, { origin: [side < 0 ? 2 : 0, 5, 2], seed: seed + 30, jitter: look.curl }));
        ear.position.set(side * (HEAD_W / 2 - 0.2), HEAD_H - 2.2, 1.6);
      } else {
        // Two voxels thick, tip leaning outward, pink on the inside face.
        const g = new VoxelGrid(3, 4, 2);
        const rows = look.ear === 'folded' ? [[0, 2], [0, 2]] : [[0, 2], [0, 2], [0, 1], [0, 0]];
        rows.forEach(([a, b], y) => g.box(a, y, 0, b, y, 1, look.earColor));
        g.set(1, 0, 1, look.earInner);
        g.set(1, 1, 1, look.earInner);
        if (look.ear === 'folded') g.box(0, 2, 1, 1, 2, 1, look.earColor);
        else g.set(0, 2, 1, look.earInner);
        const mesh = voxelMesh(g, { origin: [0, 0, 1], seed: seed + 30 });
        if (side > 0) mesh.scale.x = -1;
        ear.add(mesh);
        ear.position.set(side * (HEAD_W / 2 - 0.5), HEAD_H - 1.9, 1.6);
      }
      this.head.add(ear);
      this.ears.push(ear);
    }

    this.mouth.position.set(0, -0.6, HEAD_D + 1.6);
    this.head.add(this.mouth);
    this.crown.position.set(0, HEAD_H + 2.5, 2);
    this.head.add(this.crown);

    this.pose = this.stand();
    this.target = this.stand();
    this.apply(0);
  }

  // ---- Poses ---------------------------------------------------------------

  stand(): Pose {
    return {
      y: this.legLen, pitch: 0, roll: 0, legF: 0, legR: 0,
      headPitch: 0, headYaw: 0, headTilt: 0, headY: 0, ear: 0, tail: 0.3, eyes: 1, tongue: 0,
    };
  }

  sit(): Pose {
    const y = 1.3;
    return {
      ...this.stand(), y, pitch: Math.asin(Math.min(0.95, (this.legLen - y) / this.hipDist)),
      legR: 1.35, headPitch: 0.05, tail: 0.1,
    };
  }

  lie(): Pose {
    return { ...this.stand(), y: 1, legF: 1.45, legR: 1.4, headY: -1.2, tail: -0.2 };
  }

  sleep(): Pose {
    return { ...this.lie(), headY: -2.6, headPitch: -0.12, headTilt: 0.18, eyes: 0, tail: -0.5, roll: 0.06 };
  }

  /** Front end down, rear end up: "play with me". */
  bow(): Pose {
    return {
      ...this.stand(), pitch: -Math.asin(Math.min(0.95, (this.legLen - 1.1) / this.hipDist)),
      legF: 1.25, headPitch: 0.35, headY: 0.4, ear: 0.6, tail: 1,
    };
  }

  /** Up on the hind legs, for begging and for barking at doors. */
  rear(): Pose {
    return { ...this.stand(), pitch: 0.95, legF: 0.9, headPitch: 0.2, ear: 0.8, tail: 0.8 };
  }

  /** Braced and leaning back on a toy. */
  brace(): Pose {
    return {
      ...this.stand(), y: this.legLen - 0.8, pitch: -0.22, legF: 0.55, legR: 0.35,
      headPitch: 0.1, headY: -0.3, ear: 0.3, tail: 0.9,
    };
  }

  sniff(): Pose {
    return { ...this.stand(), pitch: -0.12, headPitch: -0.55, headY: -2.4, tail: 0.5 };
  }

  setPose(p: Partial<Pose>) {
    Object.assign(this.target, p);
  }

  /** Jump straight to the target pose, skipping the ease. */
  snap() {
    Object.assign(this.pose, this.target);
    this.apply(0);
  }

  // ---- Per-frame -----------------------------------------------------------

  update(dt: number) {
    this.time += dt;
    // Advance the wag by its current speed, so changing speed never makes the tail jump.
    this.wagPhase += dt * this.wagHz * Math.PI * 2;
    const k = 1 - Math.exp(-dt * 11);
    for (const key of POSE_KEYS) this.pose[key] += (this.target[key] - this.pose[key]) * k;

    this.blinkAt -= dt;
    if (this.blinkAt <= 0) {
      this.blink = 0.14;
      this.blinkAt = 1.5 + Math.random() * 4;
    }
    this.blink = Math.max(0, this.blink - dt);
    this.apply(dt);
  }

  private apply(_dt: number) {
    const p = this.pose;
    const t = this.time;
    const amp = this.gaitAmp;
    const ph = this.gaitPhase;

    // Stride: a trot pairs diagonal legs, a gallop pairs front with front.
    const trot = [Math.sin(ph), Math.sin(ph + Math.PI), Math.sin(ph + Math.PI), Math.sin(ph)];
    const gallop = [Math.sin(ph), Math.sin(ph + 0.5), Math.sin(ph + Math.PI - 0.3), Math.sin(ph + Math.PI + 0.2)];
    const swing = (0.35 + 0.5 * this.gallop) * amp;
    const bob = amp * (0.25 + 0.9 * this.gallop) * Math.abs(Math.sin(ph + 0.4));
    const rock = amp * this.gallop * 0.16 * Math.sin(ph + 0.9);
    const breathe = Math.sin(t * (2 + this.pant * 9)) * (0.04 + this.pant * 0.1);

    const pitch = p.pitch + rock;
    this.body.position.set(0, p.y + bob + this.air + breathe, -this.hipDist / 2);
    this.body.rotation.set(-pitch, 0, p.roll);

    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      let a = (front ? p.legF : p.legR) + swing * (trot[i] * (1 - this.gallop) + gallop[i] * this.gallop);
      if (!front && i === 3 && this.scratch > 0) a += this.scratch * (0.5 + 0.5 * Math.sin(t * 38));
      // Legs hang off the body, so cancel the body's pitch to keep the angle in world terms.
      this.legs[i].rotation.x = pitch - a;
    }

    const shake = this.shake * Math.sin(t * 46) * 0.32;
    this.head.position.set(0, 3 + p.headY, this.hipDist + 1.5);
    this.head.rotation.set(pitch - p.headPitch - this.pant * 0.03 * Math.sin(t * 20), p.headYaw + shake, p.headTilt);

    const open = Math.min(p.eyes, this.blink > 0 ? 0.12 : 1);
    for (const eye of this.eyes) eye.scale.y = Math.max(0.12, open);

    const tongue = Math.max(p.tongue, this.pant);
    this.tongue.visible = tongue > 0.3;
    this.tongue.position.y = -1.55 - 0.25 * Math.abs(Math.sin(t * 9)) * this.pant;

    const flap = amp * this.gallop * 0.25 * Math.sin(ph * 2);
    this.ears.forEach((ear, i) => {
      const side = i === 0 ? -1 : 1;
      if (this.earStyle === 'floppy') {
        ear.rotation.z = side * (0.12 + p.ear * 0.95 + flap);
        ear.rotation.x = -p.ear * 0.25;
      } else {
        ear.rotation.z = side * (0.22 - p.ear * 0.3);
        ear.rotation.x = (1 - p.ear) * -0.18 + flap;
      }
    });

    const wag = Math.sin(this.wagPhase) * this.wag;
    const upright = this.tailStyle === 'whip' ? 0.2 : 1;
    this.tail.rotation.set(pitch * 0.5 + p.tail * 0.5 - (1 - upright) * 0.45, wag * 0.75 * (1.2 - upright * 0.5), wag * 0.6 * upright);
  }

  /** World position of the mouth, written into `out`. */
  mouthWorld(out: THREE.Vector3): THREE.Vector3 {
    return this.mouth.getWorldPosition(out);
  }

  dispose() {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

interface Blob {
  x: number;
  y: number;
  z: number;
  r: number;
}

function makeBlobs(seed: number, amount: number, nx: number, ny: number, nz: number): Blob[] {
  const n = Math.round(amount * 9);
  const blobs: Blob[] = [];
  for (let i = 0; i < n; i++) {
    blobs.push({
      x: hash3(i, 1, 0, seed) * nx,
      y: (0.35 + 0.65 * hash3(i, 2, 0, seed)) * ny,
      z: hash3(i, 3, 0, seed) * nz,
      r: 1.6 + hash3(i, 4, 0, seed) * 1.5,
    });
  }
  return blobs;
}

function inBlobs(blobs: Blob[], x: number, y: number, z: number): boolean {
  for (const b of blobs) {
    const dx = x + 0.5 - b.x;
    const dy = y + 0.5 - b.y;
    const dz = z + 0.5 - b.z;
    if (dx * dx + dy * dy + dz * dz < b.r * b.r) return true;
  }
  return false;
}
