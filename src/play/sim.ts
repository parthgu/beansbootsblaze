import * as THREE from 'three';
import { DOGS, type DogProfile } from '../data/dogs';
import { DogRig } from './dogRig';
import { VoxelGrid, voxelMesh } from './voxel';
import { BEDS, BELL, BOWL, DOOR, OBSTACLES, PARK, YARD } from './yard';

/**
 * The yard simulation: three dogs, three toys, one doorbell.
 *
 * Each dog is a small state machine. Nothing here is scripted as a sequence;
 * the scenes (two dogs reaching the rope together and tugging it, everyone
 * dropping everything for the doorbell) fall out of the states reacting to
 * each other.
 */

const GRAVITY = 170;
/** Height a toy hangs at while it is being dragged. */
export const HOLD_Y = 9;
const TAU = Math.PI * 2;
/** Dogs are modelled large and shrunk to fit the yard. */
const DOG_SIZE = 0.88;
/** How high a dog is carried, in yard units. */
const LIFT = 9;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const chance = (p: number) => Math.random() < p;
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const damp = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt));
/** Does the straight line from A to B pass through a box centred on C with half-sizes H? */
function crossesBox(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, hx: number, hz: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const span: [number, number, number, number][] = [
    [ax, bx - ax, cx - hx, cx + hx],
    [az, bz - az, cz - hz, cz + hz],
  ];
  for (const [from, delta, lo, hi] of span) {
    if (Math.abs(delta) < 1e-6) {
      if (from <= lo || from >= hi) return false;
      continue;
    }
    let a = (lo - from) / delta;
    let b = (hi - from) / delta;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 >= t1) return false;
  }
  return true;
}

const gxDoor = (index: number) => DOOR.x + (index - 1) * 8;
const wrap = (a: number) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

export type BubbleKind = 'bark' | 'alert' | 'love' | 'sleep' | 'note';
export type SoundName = 'bark' | 'bell' | 'squeak' | 'bounce' | 'growl' | 'pop' | 'splash' | 'chitter' | 'spray';

export interface SimHooks {
  bubble(dog: Dog, text: string, kind: BubbleKind): void;
  /** Throw up a puff of water or sand. */
  burst(kind: 'water' | 'dirt', x: number, y: number, z: number, count: number, power?: number): void;
  /** `who` is the dog making the noise, so a recording of the real dog can be used if there is one. */
  sound(name: SoundName, pitch?: number, volume?: number, who?: string): void;
  /** Two dogs have got hold of the same toy. */
  tugStarted?(): void;
}

// ---------------------------------------------------------------------------
// Toys
// ---------------------------------------------------------------------------

export type ToyKind = 'ball' | 'rope' | 'disc' | 'bone';

export class Toy {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  readonly mesh: THREE.Object3D;
  /** `buried` is the bone before anyone has dug it up. */
  state: 'free' | 'held' | 'carried' | 'tug' | 'buried' = 'free';
  carrier: Dog | null = null;
  /** Seconds this toy stays "in play" (worth sprinting for). */
  hot = 0;
  /** Counts up each time a person picks the toy up, so dogs decide once per pick-up. */
  holdId = 0;
  yaw = 0;
  readonly radius: number;
  readonly bounce: number;
  readonly friction: number;
  /** Two dogs can hold this at once. */
  readonly tuggable: boolean;
  /** Half the distance between two mouths holding this. */
  readonly grip: number;
  private roll = 0;

  constructor(readonly kind: ToyKind) {
    if (kind === 'ball') {
      const g = new VoxelGrid(5, 5, 5);
      g.roundBox(0, 0, 0, 4, 4, 4, 0xd8ec4a);
      g.paint((x, y, z) => (y === 2 && (x === 0 || x === 4 || z === 0 || z === 4) ? 0xffffff : undefined));
      this.mesh = voxelMesh(g, { origin: [2.5, 2.5, 2.5], size: 0.6, jitter: 0.03 });
      this.radius = 1.5;
      this.bounce = 0.62;
      this.friction = 1.7;
      this.tuggable = false;
      this.grip = 1;
    } else if (kind === 'rope') {
      const g = new VoxelGrid(11, 3, 3);
      for (let x = 1; x <= 9; x++) g.set(x, 1, 1, x % 2 ? 0x5b8fe8 : 0xffffff);
      g.roundBox(0, 0, 0, 2, 2, 2, 0xf27a8a);
      g.roundBox(8, 0, 0, 10, 2, 2, 0xf27a8a);
      g.set(1, 1, 1, 0xf27a8a);
      g.set(9, 1, 1, 0xf27a8a);
      this.mesh = voxelMesh(g, { origin: [5.5, 1.5, 1.5], size: 0.68, jitter: 0.03 });
      this.radius = 1.0;
      this.bounce = 0.25;
      this.friction = 5;
      this.tuggable = true;
      this.grip = 2.9;
    } else if (kind === 'bone') {
      const g = new VoxelGrid(9, 3, 3);
      g.box(1, 1, 1, 7, 1, 1, 0xfff6e6);
      for (const x of [0, 8]) {
        g.set(x, 1, 0, 0xfff6e6);
        g.set(x, 1, 2, 0xfff6e6);
        g.set(x, 1, 1, 0xf3e4c8);
      }
      this.mesh = voxelMesh(g, { origin: [4.5, 1.5, 1.5], size: 0.72, jitter: 0.02 });
      this.radius = 0.6;
      this.bounce = 0.3;
      this.friction = 4;
      this.tuggable = true;
      this.grip = 2.6;
      this.state = 'buried';
      this.mesh.visible = false;
    } else {
      const g = new VoxelGrid(7, 1, 7);
      g.roundBox(0, 0, 0, 6, 0, 6, 0xff9f43);
      g.box(1, 0, 1, 5, 0, 5, 0xff9f43);
      g.set(0, 0, 0, null);
      g.set(6, 0, 0, null);
      g.set(0, 0, 6, null);
      g.set(6, 0, 6, null);
      g.box(2, 0, 2, 4, 0, 4, 0xffc27a);
      this.mesh = voxelMesh(g, { origin: [3.5, 0.5, 3.5], size: 0.72, jitter: 0.02 });
      this.radius = 0.5;
      this.bounce = 0.2;
      this.friction = 3.2;
      this.tuggable = true;
      this.grip = 1.6;
    }
  }

  get airborne() {
    return this.pos.y > this.radius + 0.3;
  }

  /** Where this toy will come down, ignoring bounces. */
  landing(out: THREE.Vector2): THREE.Vector2 {
    const h = this.pos.y - this.radius;
    if (h <= 0.2) return out.set(this.pos.x, this.pos.z);
    const g = this.gravity();
    const t = (this.vel.y + Math.sqrt(this.vel.y * this.vel.y + 2 * g * h)) / g;
    return out.set(
      clamp(this.pos.x + this.vel.x * t, YARD.minX, YARD.maxX),
      clamp(this.pos.z + this.vel.z * t, YARD.minZ, YARD.maxZ),
    );
  }

  private gravity() {
    // A spinning disc floats.
    const flat = Math.hypot(this.vel.x, this.vel.z);
    return this.kind === 'disc' && flat > 18 ? GRAVITY * 0.3 : GRAVITY;
  }

  update(dt: number, hooks: SimHooks) {
    if (this.state === 'free') {
      const flat = Math.hypot(this.vel.x, this.vel.z);
      this.vel.y -= this.gravity() * dt;
      this.pos.addScaledVector(this.vel, dt);

      if (this.pos.y <= this.radius) {
        this.pos.y = this.radius;
        if (this.vel.y < -14) {
          if (Math.hypot(this.pos.x - PARK.pool.x, this.pos.z - PARK.pool.z) < PARK.pool.r) {
            // Into the pool: a splash, and no bounce to speak of.
            hooks.burst('water', this.pos.x, 1.4, this.pos.z, 12);
            hooks.sound('splash', 1, 0.6);
            this.vel.multiplyScalar(0.3);
          } else {
            hooks.sound('bounce', this.kind === 'ball' ? 1 : 0.6, clamp(-this.vel.y / 90, 0.1, 1));
          }
          this.vel.y = -this.vel.y * this.bounce;
        } else {
          this.vel.y = 0;
        }
        const slow = Math.exp(-this.friction * dt);
        this.vel.x *= slow;
        this.vel.z *= slow;
      }

      // Invisible walls just outside the yard keep toys reachable.
      const pad = 3;
      if (this.pos.x < YARD.minX - pad) { this.pos.x = YARD.minX - pad; this.vel.x = Math.abs(this.vel.x) * 0.5; }
      if (this.pos.x > YARD.maxX + pad) { this.pos.x = YARD.maxX + pad; this.vel.x = -Math.abs(this.vel.x) * 0.5; }
      if (this.pos.z < YARD.minZ - 2) { this.pos.z = YARD.minZ - 2; this.vel.z = Math.abs(this.vel.z) * 0.5; }
      if (this.pos.z > YARD.maxZ + pad) { this.pos.z = YARD.maxZ + pad; this.vel.z = -Math.abs(this.vel.z) * 0.5; }

      if (this.kind === 'ball') this.roll += (flat / this.radius) * dt;
      else if (this.kind === 'disc') this.yaw += flat * 0.25 * dt;
      else if (flat > 2) this.yaw += flat * 0.05 * dt;
    }
    this.hot = Math.max(0, this.hot - dt);

    this.mesh.position.copy(this.pos);
    if (this.kind === 'ball') {
      const dir = Math.atan2(this.vel.x, this.vel.z);
      this.mesh.rotation.set(this.roll, dir, 0, 'YXZ');
    } else {
      this.mesh.rotation.set(0, this.yaw, 0);
    }
  }

  drop(vx = 0, vy = 0, vz = 0) {
    this.state = 'free';
    this.carrier = null;
    this.vel.set(vx, vy, vz);
  }
}

// ---------------------------------------------------------------------------
// Dogs
// ---------------------------------------------------------------------------

type State =
  | 'idle' | 'walk' | 'sniff' | 'sit' | 'lie' | 'nap' | 'drink' | 'pet'
  | 'beg' | 'chase' | 'carry' | 'wait' | 'chew'
  | 'tug' | 'tumble' | 'pursue' | 'cheer'
  | 'alert' | 'door' | 'doorCalm'
  | 'zoom' | 'invite' | 'flee' | 'tag'
  | 'held' | 'drop' | 'gawk'
  | 'agility' | 'splash' | 'dig' | 'rally' | 'flutter';

/** States a doorbell, a toy, or a hand should not have to wait for. */
const INTERRUPTIBLE = new Set<State>(['idle', 'walk', 'sniff', 'sit', 'lie', 'drink', 'wait', 'pet', 'chew', 'invite', 'cheer', 'gawk']);

const BARKS: Record<string, string[]> = {
  beans: ['WOOF', 'BORK', 'WOOF!'],
  boots: ['ruff!', 'bark!', 'ruff!'],
  blaze: ['yip!', 'arf!', 'yap!'],
};

export class Dog {
  readonly rig: DogRig;
  readonly pos = new THREE.Vector2();
  heading = 0;
  speed = 0;
  /** 0 flat out, 1 fresh. */
  energy = rand(0.7, 1);
  /** 0 calm, 1 beside themselves. Drives the tail. */
  excite = 0.2;
  state: State = 'idle';
  /** Seconds in the current state. */
  t = 0;
  carrying: Toy | null = null;

  timer = 1;
  private goal: THREE.Vector2 | null = null;
  private goalSpeed = 0;
  private arrive = 1.5;
  private look: THREE.Vector3 | null = null;
  /** The toy this dog has its eye on, and the dog it is playing with. */
  toy: Toy | null = null;
  buddy: Dog | null = null;
  private next: State | null = null;
  private purpose: 'return' | 'keep' | 'bed' = 'return';
  /** Which piece of agility kit this dog is having a go at, and which way it is running it. */
  course: 'tunnel' | 'hurdle' = 'tunnel';
  private dir = 1;
  /** Leg-paddling on the spot (digging, being carried), 0..1. */
  private paddle = 0;
  private inTunnel = false;
  private barkIn = 0;
  private airV = 0;
  private exert = 0;
  private stage = 0;
  private slot = 0;
  decidedHold = -1;
  /** Begging: standing in place by the held toy, rather than still on the way to it. */
  private begSettled = false;
  tugRest = 0;
  private alertIn = -1;
  private waypoints = 0;
  private readonly tmp2 = new THREE.Vector2();
  private readonly tmp3 = new THREE.Vector3();

  constructor(
    readonly profile: DogProfile,
    readonly index: number,
    private world: World,
  ) {
    this.rig = new DogRig(profile.look, index + 1, DOG_SIZE);
  }

  get id() { return this.profile.id; }
  get mind() { return this.profile.mind; }
  get busy() { return !INTERRUPTIBLE.has(this.state); }
  get asleep() { return this.state === 'nap'; }

  // ---- Small actions -------------------------------------------------------

  bark(loud = 1) {
    this.world.hooks.bubble(this, pick(BARKS[this.id] ?? ['woof']), 'bark');
    this.world.hooks.sound('bark', this.mind.voice, 0.5 + 0.5 * loud, this.id);
    this.hop(9 + 6 * loud);
    this.excite = Math.min(1, this.excite + 0.3);
  }

  hop(v: number) {
    if (this.rig.air <= 0.01) this.airV = v;
  }

  /** Let go of whatever is in the mouth. */
  release(vx = 0, vy = 6, vz = 0) {
    if (!this.carrying) return;
    this.rig.mouthWorld(this.carrying.pos);
    this.carrying.drop(vx, vy, vz);
    this.carrying = null;
  }

  take(toy: Toy) {
    toy.state = 'carried';
    toy.carrier = this;
    toy.vel.set(0, 0, 0);
    this.carrying = toy;
  }

  /** Scheduled from the doorbell: react after this dog's own delay. */
  hearBell(delay: number) {
    this.alertIn = delay;
  }

  private go(x: number, z: number, speed: number, arrive = 1.8) {
    // Nobody can stand inside the tunnel's walls: a spot there means the middle of the passage.
    const t = PARK.tunnel;
    if (Math.abs(x - t.x) < t.half && Math.abs(z - t.z) < t.outer + 2.2) z = t.z;
    this.goal = (this.goal ?? new THREE.Vector2()).set(
      clamp(x, YARD.minX, YARD.maxX),
      clamp(z, YARD.minZ, YARD.maxZ),
    );
    this.goalSpeed = speed;
    this.arrive = arrive;
  }

  private stop() {
    this.goal = null;
  }

  private dist(x: number, z: number) {
    return Math.hypot(x - this.pos.x, z - this.pos.y);
  }

  private face(x: number, z: number, dt: number, rate = 8) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.y);
    this.heading += wrap(want - this.heading) * (1 - Math.exp(-rate * dt));
  }

  private get run() {
    return this.mind.speed * (0.72 + 0.28 * this.energy);
  }

  private get trot() {
    return this.mind.speed * 0.42;
  }

  private get stroll() {
    return 9 + this.mind.speed * 0.06;
  }

  // ---- State changes -------------------------------------------------------

  enter(state: State, opts: { toy?: Toy; buddy?: Dog; next?: State; purpose?: Dog['purpose'] } = {}) {
    const rig = this.rig;
    this.state = state;
    this.t = 0;
    this.stage = 0;
    this.toy = opts.toy ?? null;
    this.buddy = opts.buddy ?? null;
    this.next = opts.next ?? null;
    if (opts.purpose) this.purpose = opts.purpose;
    this.look = null;
    rig.shake = 0;
    rig.scratch = 0;
    this.paddle = 0;
    this.stop();

    switch (state) {
      case 'idle':
        rig.setPose(rig.stand());
        this.timer = rand(0.5, 2.2);
        break;
      case 'walk': {
        rig.setPose(rig.stand());
        this.timer = 10;
        break;
      }
      case 'sniff':
        rig.setPose(rig.sniff());
        this.timer = rand(1.6, 3.2);
        break;
      case 'sit':
        rig.setPose(rig.sit());
        this.timer = rand(3, 7);
        break;
      case 'lie':
        rig.setPose(rig.lie());
        this.timer = rand(4, 9);
        break;
      case 'nap':
        rig.setPose(rig.sleep());
        this.timer = rand(2, 3);
        break;
      case 'drink':
        rig.setPose(rig.sniff());
        this.timer = rand(2.2, 3.5);
        break;
      case 'pet':
        rig.setPose({ ...rig.sit(), eyes: 0, headPitch: 0.3, ear: 0.2, tail: 1 });
        this.timer = 1.7;
        this.excite = 1;
        break;
      case 'beg':
        rig.setPose(rig.stand());
        this.begSettled = false;
        this.barkIn = rand(0.8, 2.5);
        this.timer = rand(1.5, 3);
        break;
      case 'chase':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 0.8 });
        this.timer = 12;
        break;
      case 'carry':
        rig.setPose({ ...rig.stand(), headPitch: 0.22, tail: 1, ear: 0.4 });
        this.timer = rand(3, 5.5);
        this.waypoints = 0;
        break;
      case 'wait':
        rig.setPose(rig.bow());
        this.timer = rand(9, 13);
        this.barkIn = rand(2.5, 4);
        break;
      case 'chew':
        rig.setPose({ ...rig.lie(), headY: -1.8, headPitch: -0.15 });
        this.timer = rand(8, 14);
        break;
      case 'tug':
        rig.setPose(rig.brace());
        rig.shake = 1;
        this.excite = 1;
        break;
      case 'tumble':
        rig.setPose({ ...rig.sit(), eyes: 0.15, ear: 0, tail: -0.5, headPitch: 0.25 });
        this.timer = 1;
        this.hop(15);
        this.speed = -16;
        break;
      case 'pursue':
        rig.setPose({ ...rig.stand(), ear: 0.8, tail: 0.8 });
        break;
      case 'cheer':
        rig.setPose({ ...rig.stand(), ear: 0.7, tail: 1 });
        this.barkIn = rand(0.3, 1);
        this.slot = rand(0, TAU);
        break;
      case 'alert':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 0.9, headPitch: 0.15, headTilt: chance(0.5) ? 0.3 : -0.3 });
        this.timer = rand(0.3, 0.55);
        this.speed = 0;
        this.excite = 1;
        this.world.hooks.bubble(this, '!', 'alert');
        break;
      case 'door':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 0.9 });
        this.barkIn = 0;
        break;
      case 'doorCalm':
        rig.setPose({ ...rig.sit(), ear: 1, headTilt: 0.3 });
        this.timer = 2 + this.mind.barky * 2.5 + rand(0, 1.5);
        this.barkIn = this.timer * 0.5;
        break;
      case 'zoom':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 1, tongue: 1 });
        this.waypoints = Math.floor(rand(5, 9));
        this.excite = 1;
        this.zoomPoint();
        break;
      case 'invite':
        rig.setPose(rig.stand());
        this.timer = 6;
        break;
      case 'flee':
      case 'tag':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 1 });
        this.timer = rand(7, 11);
        this.excite = 1;
        break;
      case 'agility':
        rig.setPose({ ...rig.stand(), ear: 0.8, tail: 0.9 });
        this.timer = 9;
        this.excite = Math.max(this.excite, 0.6);
        // Start from whichever end is nearer.
        this.dir = this.pos.x < PARK[this.course].x ? 1 : -1;
        break;
      case 'splash':
        rig.setPose({ ...rig.stand(), ear: 0.6, tail: 1 });
        break;
      case 'dig':
        rig.setPose({ ...rig.stand(), tail: 0.8 });
        break;
      case 'rally':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 0.9 });
        this.barkIn = rand(0, 0.6);
        this.excite = 1;
        break;
      case 'flutter':
        rig.setPose({ ...rig.stand(), ear: 1, tail: 1 });
        this.timer = rand(5, 8);
        this.barkIn = 0;
        break;
      case 'held':
        // Scooped up under the front legs: chest up, back legs dangling.
        this.paddle = 0.4;
        rig.setPose({ ...rig.stand(), pitch: 0.6, legF: 0.5, legR: -0.25, headPitch: -0.25, ear: 0.2, tail: -0.3 });
        this.speed = 0;
        this.airV = 0;
        this.excite = Math.max(this.excite, 0.5);
        this.barkIn = rand(1.5, 4);
        break;
      case 'drop':
        rig.setPose({ ...rig.stand(), ear: 0.5, tail: 0.4 });
        this.timer = 0.9;
        break;
      case 'gawk':
        rig.setPose({ ...rig.sit(), ear: 1, tail: 0.8 });
        this.barkIn = rand(0.6, 2.5);
        this.timer = rand(1, 2.5);
        break;
    }
  }

  private zoomPoint() {
    const a = rand(0, TAU);
    this.go(Math.sin(a) * rand(22, 44), 2 + Math.cos(a) * rand(12, 22), this.run * 1.12, 6);
  }

  /** Nothing in particular is happening: choose something to do. */
  private pickIdle() {
    const w = this.world;
    const m = this.mind;
    const others = w.dogs.filter((d) => d !== this);
    const options: [number, () => void][] = [];

    if (this.energy < 0.28) {
      const bed = BEDS[this.id];
      this.enter('walk', { next: 'nap' });
      this.go(bed.x, bed.z, this.stroll, 2);
      return;
    }

    options.push([3, () => {
      this.enter('walk');
      this.go(rand(YARD.minX + 6, YARD.maxX - 6), rand(YARD.minZ + 4, YARD.maxZ - 3), this.stroll);
    }]);
    options.push([1.6, () => this.enter('sniff')]);
    options.push([1.8, () => this.enter('sit')]);
    options.push([1.2 + (1 - this.energy) * 2.5, () => this.enter('lie')]);
    options.push([0.5 + (1 - this.energy), () => {
      this.enter('walk', { next: 'drink' });
      this.go(BOWL.x + rand(-1, 1), BOWL.z - 3 + this.rig.reach + 1.5, this.stroll, 1.4);
    }]);

    if (this.energy > 0.55) {
      options.push([0.35 * m.social, () => this.enter('zoom')]);
      options.push([0.8, () => {
        this.course = chance(0.5) ? 'tunnel' : 'hurdle';
        this.enter('agility');
      }]);
      options.push([0.45, () => this.enter('flutter')]);

      const playmate = others.find((d) => !d.busy && !d.asleep && d.energy > 0.4 && !d.carrying);
      if (playmate) options.push([1.3 * m.social, () => this.enter('invite', { buddy: playmate })]);

      // Fetch something and put it at your feet, unprompted.
      const spare = w.toys.find((t) => t.state === 'free' && t.hot <= 0 && !t.airborne && !w.claimed(t));
      if (spare && !w.pointer.held) {
        options.push([1.1 * m.toyDrive, () => {
          this.enter('chase', { toy: spare });
          this.goalSpeed = this.trot;
        }]);
      }

      // "Whichever one someone else has."
      const chewer = others.find((d) => d.state === 'chew' && d.carrying?.tuggable);
      if (chewer) options.push([1.6 * m.toyDrive, () => this.enter('pursue', { buddy: chewer })]);
    }

    // The rest of the park.
    options.push([0.45 + (1 - this.energy) * 0.8, () => this.enter('splash')]);
    options.push([0.6, () => this.enter('dig')]);
    options.push([0.4, () => {
      this.enter('walk', { next: 'sniff' });
      this.go(PARK.hydrant.x + 1, PARK.hydrant.z + 2.5 + this.rig.reach, this.stroll, 1.5);
    }]);

    let total = 0;
    for (const [weight] of options) total += weight;
    let r = Math.random() * total;
    for (const [weight, act] of options) {
      r -= weight;
      if (r <= 0) return act();
    }
    options[0][1]();
  }

  // ---- Frame update --------------------------------------------------------

  update(dt: number) {
    const w = this.world;
    const rig = this.rig;
    this.t += dt;
    this.timer -= dt;
    this.barkIn -= dt;
    this.tugRest -= dt;

    if (this.alertIn >= 0) {
      this.alertIn -= dt;
      if (this.alertIn < 0) w.startle(this);
    }

    switch (this.state) {
      case 'idle': {
        if (this.stage === 0 && this.t > 0.3) {
          this.stage = 1;
          this.look = chance(0.5) && w.pointer.active ? w.pointer.ground : null;
        }
        if (this.timer <= 0) this.pickIdle();
        break;
      }

      case 'walk': {
        if (!this.goal || this.dist(this.goal.x, this.goal.y) < this.arrive || this.timer <= 0) {
          const next = this.next;
          if (next === 'nap') {
            this.enter('nap');
          } else if (next) this.enter(next);
          else this.enter(chance(0.4) ? 'sniff' : 'idle');
        }
        break;
      }

      case 'sniff': {
        rig.target.headYaw = Math.sin(this.t * 2.3) * 0.5;
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'sit': {
        this.look = w.pointer.active ? w.pointer.ground : null;
        if (this.stage === 0 && this.t > 1.5 && chance(dt * 0.25)) this.stage = 1;
        if (this.stage === 1) {
          rig.scratch = 1;
          rig.target.headTilt = 0.35;
          if (chance(dt * 0.9)) {
            this.stage = 2;
            rig.scratch = 0;
            rig.target.headTilt = 0;
          }
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'lie': {
        this.look = w.pointer.active ? w.pointer.ground : null;
        if (this.timer <= 0) {
          if (this.energy < 0.45) this.enter('nap');
          else this.enter('idle');
        }
        break;
      }

      case 'nap': {
        this.energy = Math.min(1, this.energy + dt * 0.06);
        if (this.timer <= 0) {
          w.hooks.bubble(this, 'z', 'sleep');
          this.timer = rand(1.6, 2.6);
        }
        if (this.energy > 0.92) this.enter('idle');
        break;
      }

      case 'drink': {
        this.face(BOWL.x, BOWL.z - 3, dt);
        rig.target.headY = -2.4 + Math.sin(this.t * 14) * 0.35;
        this.energy = Math.min(1, this.energy + dt * 0.03);
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'pet': {
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'beg': {
        const toy = w.pointer.held;
        if (!toy) {
          this.enter('idle');
          break;
        }
        // Each dog takes its own spot around the toy so they don't stack.
        // Come at it from wherever they already are, and stop with the nose just short of it.
        // (Straight out from the toy toward the dog. An earlier version aimed a little to one side,
        // which for a big dog put the spot forever a few steps ahead, and he circled the toy.)
        const away = Math.atan2(this.pos.x - toy.pos.x, this.pos.y - toy.pos.z);
        let gx = toy.pos.x + Math.sin(away) * (rig.reach + 2.5);
        let gz = toy.pos.z + Math.cos(away) * (rig.reach + 2.5);
        // With the toy held beside the tunnel and the dog on the far side, that spot is in the
        // tunnel's wall, where nobody can stand. Take the nearest spot on the toy's own side.
        const tn = PARK.tunnel;
        const pad = 2.6;
        if (Math.abs(gx - tn.x) < tn.half + pad && Math.abs(gz - tn.z) < tn.outer + pad) {
          if (Math.abs(toy.pos.z - tn.z) >= tn.outer) gz = tn.z + Math.sign(toy.pos.z - tn.z) * (tn.outer + pad);
          else if (Math.abs(toy.pos.x - tn.x) >= tn.half && Math.abs(gz - tn.z) >= tn.inner - 1) gx = tn.x + Math.sign(toy.pos.x - tn.x) * (tn.half + pad);
        }
        // Measure to where we can actually stand, which near the tunnel is not always the spot we wanted.
        this.go(gx, gz, this.trot, 2);
        const d = this.dist(this.goal!.x, this.goal!.y);
        this.look = toy.pos;
        this.excite = Math.min(1, this.excite + dt);
        // Once in place, stay put until the toy has really moved on. Without the slack, a dog
        // that had to turn its back to reach its spot would turn to look, drift off it, and go round again.
        if (d > (this.begSettled ? 6 : 3.2)) {
          this.begSettled = false;
          this.go(gx, gz, d > 14 ? this.run : this.trot, 2);
          rig.setPose({ ...rig.stand(), ear: 1, tail: 1 });
        } else {
          this.begSettled = true;
          this.stop();
          this.face(toy.pos.x, toy.pos.z, dt);
          if (this.timer <= 0) {
            // Alternate between dancing on the spot, sitting pretty, and jumping for it.
            this.stage = (this.stage + 1) % 3;
            this.timer = rand(0.9, 2);
            if (this.stage === 0) rig.setPose({ ...rig.stand(), ear: 1, tail: 1 });
            else if (this.stage === 1) rig.setPose({ ...rig.sit(), ear: 1, tail: 1, headPitch: 0.5 });
            else {
              rig.setPose(rig.rear());
              this.hop(24);
            }
          }
          if (this.barkIn <= 0) {
            this.barkIn = rand(1.5, 4) / (0.4 + this.mind.barky);
            this.bark(0.6);
          }
        }
        break;
      }

      case 'chase': {
        const toy = this.toy;
        if (!toy || toy.state === 'held') {
          this.enter(w.pointer.held ? 'beg' : 'idle');
          break;
        }
        if (toy.state === 'carried' || toy.state === 'tug') {
          // Somebody beat us to it.
          if (toy.carrier && toy.carrier !== this) this.enter('pursue', { buddy: toy.carrier });
          else this.enter('idle');
          break;
        }
        const fetching = toy.hot > 0;
        const target = toy.landing(this.tmp2);
        this.go(target.x, target.y, fetching ? this.run : this.trot, rig.reach * 0.7);
        this.look = toy.pos;
        const d = this.dist(toy.pos.x, toy.pos.z);
        // Distance from the nose, not from the middle of the dog.
        const nose = Math.hypot(
          toy.pos.x - (this.pos.x + Math.sin(this.heading) * rig.reach),
          toy.pos.z - (this.pos.y + Math.cos(this.heading) * rig.reach),
        );
        if (nose < 6 && toy.airborne && toy.pos.y < 12 && toy.vel.y < 0) this.hop(26);
        if ((nose < 3.4 || d < 3.5) && toy.pos.y < 5 + rig.air) {
          w.grabbed(this, toy, fetching);
          break;
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'carry': {
        const toy = this.carrying;
        if (!toy) {
          this.enter('idle');
          break;
        }
        if (this.purpose === 'keep') {
          // Parade it around, staying away from whoever is following.
          const chaser = w.dogs.find((d) => d !== this && d.state === 'pursue' && d.buddy === this);
          if (!this.goal || this.dist(this.goal.x, this.goal.y) < 5) {
            let x = rand(YARD.minX + 8, YARD.maxX - 8);
            let z = rand(YARD.minZ + 5, YARD.maxZ - 5);
            if (chaser) {
              x = clamp(this.pos.x + (this.pos.x - chaser.pos.x) * 3 + rand(-18, 18), YARD.minX + 6, YARD.maxX - 6);
              z = clamp(this.pos.y + (this.pos.y - chaser.pos.y) * 3 + rand(-12, 12), YARD.minZ + 4, YARD.maxZ - 4);
            }
            this.go(x, z, this.run * 0.86, 4);
          }
          if (this.timer <= 0) {
            this.purpose = chance(this.mind.keeper * 0.7) ? 'bed' : 'return';
            this.stop();
          }
        } else if (this.purpose === 'bed') {
          const bed = BEDS[this.id];
          this.go(bed.x, bed.z, this.trot, 2);
          if (this.dist(bed.x, bed.z) < 2.4) {
            w.settle(toy);
            this.enter('chew');
            this.carrying = toy;
          }
        } else {
          const spot = w.returnSpot;
          this.go(spot.x, spot.y, this.trot * 1.15, 2);
          if (this.dist(spot.x, spot.y) < 2.6) {
            this.release(Math.sin(this.heading) * 3, 4, Math.cos(this.heading) * 3 + 2);
            w.settle(toy);
            this.enter('wait', { toy });
          }
        }
        break;
      }

      case 'wait': {
        // Dropped it at the front. Now stare at the person until they throw it again.
        this.face(this.pos.x, this.pos.y + 50, dt, 5);
        this.look = this.tmp3.set(this.pos.x, 16, this.pos.y + 60);
        if (this.stage === 0 && this.t > 1.1) {
          this.stage = 1;
          rig.setPose({ ...rig.sit(), ear: 0.6, tail: 0.8 });
        }
        this.excite = Math.max(this.excite, 0.7);
        if (this.barkIn <= 0 && this.toy) {
          this.barkIn = rand(3, 5.5);
          if (chance(0.5 + this.mind.barky * 0.4)) this.bark(0.5);
          else {
            // Nudge the toy toward the camera: "this. This thing here."
            rig.setPose(rig.bow());
            this.stage = 0;
            this.t = 0.4;
            if (this.toy.state === 'free' && this.dist(this.toy.pos.x, this.toy.pos.z) < 9) this.toy.vel.set(rand(-4, 4), 9, 9);
          }
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'chew': {
        const toy = this.carrying;
        if (!toy) {
          this.enter('idle');
          break;
        }
        rig.target.headPitch = -0.15 + Math.sin(this.t * 9) * 0.12;
        rig.target.headTilt = Math.sin(this.t * 1.3) * 0.25;
        if (this.timer <= 0) {
          this.release(0, 2, 0);
          this.enter('idle');
        }
        break;
      }

      case 'tug':
        // Driven by the Tug itself; see World.updateTug.
        if (chance(dt * 0.45)) w.hooks.bubble(this, 'grr', 'note');
        return;

      case 'agility': {
        // Line up at one end of the kit, then run to the other. Going through the tunnel and
        // over the bar happens by itself, the same as when chasing a toy across them.
        const tunnel = this.course === 'tunnel';
        const kit = PARK[this.course];
        const reach = tunnel ? PARK.tunnel.half + 6 : 13;
        const end = (dir: number): [number, number] => [kit.x + dir * reach, kit.z];
        const [sx, sz] = end(-this.dir);
        const [ex, ez] = end(this.dir);
        if (this.stage === 0) {
          this.go(sx, sz, this.trot, 2);
          if (this.dist(sx, sz) < 2.6) this.stage = 1;
        } else {
          this.go(ex, ez, tunnel ? this.trot * 1.2 : this.run * 0.85, 2);
          if (this.dist(ex, ez) < 3) {
            this.excite = 1;
            if (chance(0.5)) this.bark(0.4);
            // Sometimes once is not enough.
            this.enter(chance(0.35) && this.energy > 0.4 ? 'agility' : 'idle');
            break;
          }
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'splash': {
        const pool = PARK.pool;
        if (this.stage === 0) {
          this.go(pool.x, pool.z, this.trot, 2.5);
          if (this.dist(pool.x, pool.z) < 3.6) {
            this.stage = 1;
            this.t = 0;
            this.stop();
            this.hop(22);
            w.hooks.burst('water', this.pos.x, 1.4, this.pos.y, 14);
            w.hooks.sound('splash', 1, 0.7);
          }
          if (this.t > 9) this.enter('idle');
        } else if (this.stage === 1) {
          // Romp about: bounce, spin, send water everywhere.
          if (this.barkIn <= 0) {
            this.barkIn = rand(0.45, 0.8);
            this.hop(rand(14, 22));
            this.heading += rand(-1.3, 1.3);
            w.hooks.burst('water', this.pos.x, 1.4, this.pos.y, 9);
            w.hooks.sound('splash', rand(0.9, 1.2), 0.4);
          }
          if (this.t > 3.2) {
            this.stage = 2;
            this.t = 0;
            rig.setPose({ ...rig.lie(), tongue: 1, tail: 0.6 });
          }
        } else if (this.stage === 2) {
          // …then lie in it.
          this.energy = Math.min(1, this.energy + dt * 0.05);
          if (this.t > 3.6) {
            this.stage = 3;
            this.t = 0;
            rig.setPose(rig.stand());
            rig.shake = 1;
            w.hooks.burst('water', this.pos.x, 4, this.pos.y, 16, 0.7);
          }
        } else if (this.t > 0.7) {
          this.enter('idle');
        }
        break;
      }

      case 'dig': {
        const pit = PARK.sand;
        if (this.stage === 0) {
          this.go(pit.x + (this.index - 1) * 2.5, pit.z + 1, this.stroll * 1.5, 2);
          if (this.dist(pit.x + (this.index - 1) * 2.5, pit.z + 1) < 2.8) {
            this.stage = 1;
            this.t = 0;
            this.stop();
            rig.setPose({ ...rig.bow(), headPitch: -0.3, tail: 0.9 });
            this.paddle = 0.9;
          }
          if (this.t > 9) this.enter('idle');
        } else {
          rig.gaitPhase += dt * 15;
          if (this.barkIn <= 0) {
            // Sand goes out the back.
            this.barkIn = 0.16;
            w.hooks.burst('dirt', this.pos.x - Math.sin(this.heading) * 3, 1, this.pos.y - Math.cos(this.heading) * 3, 2, 0.8);
          }
          if (this.t > 4) {
            w.dug(this);
            this.enter('sniff');
          }
        }
        break;
      }

      case 'rally': {
        // Everyone to the same spot to shout at the same thing.
        const r = w.rally;
        if (!r) {
          this.enter('idle');
          break;
        }
        const a = (this.index - 1) * 0.9;
        const gx = r.x + Math.sin(a) * r.radius;
        const gz = r.z + Math.cos(a) * r.radius;
        this.look = this.tmp3.set(r.x, r.lookY, r.z);
        if (this.dist(gx, gz) > 3) {
          this.go(gx, gz, this.run, 2);
        } else {
          this.stop();
          this.face(r.x, r.z, dt);
          if (this.barkIn <= 0) {
            this.barkIn = rand(0.4, 1.1) / (0.45 + this.mind.barky * 0.7);
            if (r.kind === 'squirrel') {
              this.bark(1);
              if (chance(0.3)) {
                rig.setPose(rig.rear());
                this.stage = 1;
                this.timer = 0.7;
              }
            } else {
              // Biting at the water.
              this.hop(rand(16, 26));
              if (chance(0.5)) this.bark(0.5);
              w.hooks.burst('water', this.pos.x, 3, this.pos.y, 5, 0.7);
            }
          }
          if (this.stage === 1 && this.timer <= 0) {
            this.stage = 0;
            rig.setPose({ ...rig.stand(), ear: 1, tail: 0.9 });
          }
        }
        break;
      }

      case 'flutter': {
        // A butterfly. Must be caught. Never is.
        const fly = w.flies[this.index % w.flies.length];
        this.look = fly;
        this.go(fly.x, fly.z, this.trot * 1.2, 2.5);
        if (this.dist(fly.x, fly.z) < 5 && this.barkIn <= 0) {
          this.barkIn = rand(0.6, 1.2);
          this.hop(rand(18, 26));
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'held': {
        // Follow the hand, swinging a little behind it.
        const to = w.holdTarget;
        const k = 1 - Math.exp(-14 * dt);
        const vx = ((to.x - this.pos.x) * k) / Math.max(dt, 1e-4);
        const vz = ((to.z - this.pos.y) * k) / Math.max(dt, 1e-4);
        this.pos.x += (to.x - this.pos.x) * k;
        this.pos.y += (to.z - this.pos.y) * k;
        this.heading += wrap(0.25 - this.heading) * (1 - Math.exp(-5 * dt));
        rig.air = damp(rig.air, LIFT / rig.scale, 12, dt);
        rig.target.roll = clamp(-vx * 0.012, -0.5, 0.5);
        rig.target.pitch = 0.6 + clamp(vz * 0.008, -0.3, 0.3);
        // Paddle the legs: slowly when hanging still, faster when swung about.
        rig.gaitPhase += dt * (3.5 + Math.min(6, Math.hypot(vx, vz) * 0.12));
        // Look out at whoever is doing the carrying.
        this.look = this.tmp3.set(this.pos.x, LIFT + 8, this.pos.y + 70);
        if (this.barkIn <= 0) {
          this.barkIn = rand(2.5, 6) / (0.4 + this.mind.barky);
          if (chance(0.6)) this.bark(0.4);
        }
        break;
      }

      case 'drop': {
        // Falling, then a shake once all four paws are down.
        if (this.stage === 0) {
          if (rig.air <= 0) {
            this.stage = 1;
            this.timer = 0.55;
            rig.shake = 1;
            w.hooks.sound('bounce', 0.7, 0.35);
          }
        } else if (this.timer <= 0) {
          rig.shake = 0;
          w.landed(this);
        }
        break;
      }

      case 'gawk': {
        // Somebody is being carried. Watch closely and offer opinions.
        const up = w.pointer.heldDog;
        if (!up) {
          this.enter('idle');
          break;
        }
        const d = this.dist(up.pos.x, up.pos.y);
        this.look = this.tmp3.set(up.pos.x, LIFT + 4, up.pos.y);
        if (d > 15) {
          this.go(up.pos.x, up.pos.y, this.trot, 11);
          rig.setPose({ ...rig.stand(), ear: 1, tail: 0.8 });
          this.stage = 0;
        } else {
          this.stop();
          this.face(up.pos.x, up.pos.y, dt);
          if (this.stage === 0) {
            this.stage = 1;
            rig.setPose({ ...rig.sit(), ear: 1, tail: 0.8 });
          }
          if (this.barkIn <= 0) {
            this.barkIn = rand(1.2, 3.5) / (0.4 + this.mind.barky);
            this.bark(0.6);
          }
        }
        break;
      }

      case 'tumble': {
        this.speed = damp(this.speed, 0, 6, dt);
        this.pos.x += Math.sin(this.heading) * this.speed * dt;
        this.pos.y += Math.cos(this.heading) * this.speed * dt;
        if (this.timer <= 0) {
          const winner = this.buddy;
          if (winner?.carrying && this.energy > 0.2) this.enter('pursue', { buddy: winner });
          else this.enter('idle');
        }
        break;
      }

      case 'pursue': {
        const target = this.buddy;
        const toy = target?.carrying;
        if (!target || !toy) {
          // They put it down. Either it is on offer at the front, or it is up for grabs.
          const offered = target?.state === 'wait' ? target.toy : null;
          if (offered) {
            this.enter('walk', { next: 'wait' });
            const side = this.index % 2 ? 1 : -1;
            this.go(w.returnSpot.x + side * rand(8, 12), w.returnSpot.y - rand(0, 3), this.trot, 2);
          } else this.enter('idle');
          break;
        }
        const d = this.dist(target.pos.x, target.pos.y);
        this.look = this.tmp3.set(target.pos.x, 5, target.pos.y);
        const wantsIt = toy.tuggable && target.tugRest <= 0 && this.tugRest <= 0 && this.energy > 0.15;
        if (wantsIt) {
          this.go(target.pos.x, target.pos.y, this.run, 2);
          if (d < rig.reach + target.rig.reach * 0.5 + 2) w.startTug(target, this, toy);
        } else {
          // Can't take it: trail along behind.
          if (d > 16) this.go(target.pos.x, target.pos.y, Math.min(this.run, target.speed + 8), 12);
          else this.stop();
        }
        if (this.t > 14) this.enter('idle');
        break;
      }

      case 'cheer': {
        const tug = w.tug;
        if (!tug) {
          this.enter('idle');
          break;
        }
        // Stand off to one side of the tug of war, shouting advice, and switch sides now and then.
        const side = Math.sin(this.slot + this.t * 0.8) > 0 ? 1 : -1;
        const gx = tug.center.x + Math.cos(tug.angle) * 13 * side;
        const gz = tug.center.y - Math.sin(tug.angle) * 13 * side;
        const d = this.dist(gx, gz);
        this.look = this.tmp3.set(tug.center.x, 4, tug.center.y);
        if (d > 4) {
          this.go(gx, gz, this.trot * 1.3, 2);
          rig.setPose({ ...rig.stand(), ear: 0.7, tail: 1 });
        } else {
          this.stop();
          this.face(tug.center.x, tug.center.y, dt);
          if (this.barkIn <= 0) {
            this.barkIn = rand(0.7, 1.8) / (0.5 + this.mind.barky);
            this.bark(0.7);
            rig.setPose(chance(0.4) ? rig.bow() : { ...rig.stand(), ear: 0.7, tail: 1 });
          }
        }
        break;
      }

      case 'alert': {
        this.face(DOOR.x, -30, dt, 14);
        this.look = BELL;
        if (this.timer <= 0) this.enter('door');
        break;
      }

      case 'door': {
        // Fan out across the doormat.
        const gx = DOOR.x + (this.index - 1) * 8;
        const gz = -29 + rig.reach + 1.5 + Math.abs(this.index - 1) * 2;
        const d = this.dist(gx, gz);
        this.look = BELL;
        if (d > 3) {
          this.go(gx, gz, this.run * 1.05, 2);
        } else {
          this.stop();
          this.face(gxDoor(this.index), -34, dt);
          if (this.barkIn <= 0) {
            this.barkIn = rand(0.35, 0.9) / (0.45 + this.mind.barky * 0.7);
            this.bark(1);
            // Every so often, both paws up on the door.
            if (chance(0.22)) {
              rig.setPose(rig.rear());
              this.stage = 1;
              this.timer = 0.7;
            }
          }
          if (this.stage === 1 && this.timer <= 0) {
            this.stage = 0;
            rig.setPose({ ...rig.stand(), ear: 1, tail: 0.9 });
          }
        }
        if (w.commotion <= 0 && d <= 3) this.enter('doorCalm');
        if (w.commotion <= -4) this.enter('idle');
        break;
      }

      case 'doorCalm': {
        // Nobody came in. Keep an eye on it anyway.
        this.face(gxDoor(this.index), -34, dt);
        this.look = BELL;
        rig.target.headTilt = Math.sin(this.t * 1.7 + this.index) > 0 ? 0.32 : -0.32;
        if (this.barkIn <= 0 && this.barkIn > -dt * 1.5 && chance(this.mind.barky)) {
          w.hooks.bubble(this, 'woof.', 'bark');
          w.hooks.sound('bark', this.mind.voice * 0.9, 0.35, this.id);
        }
        if (this.timer <= 0) this.enter('idle');
        break;
      }

      case 'zoom': {
        if (!this.goal || this.dist(this.goal.x, this.goal.y) < 7) {
          this.waypoints--;
          if (this.waypoints <= 0 || this.energy < 0.3) {
            this.enter('idle');
            break;
          }
          this.zoomPoint();
        }
        break;
      }

      case 'invite': {
        const buddy = this.buddy;
        if (!buddy || buddy.busy || this.timer <= 0) {
          this.enter('idle');
          break;
        }
        const d = this.dist(buddy.pos.x, buddy.pos.y);
        this.look = this.tmp3.set(buddy.pos.x, 5, buddy.pos.y);
        if (this.stage === 0) {
          this.go(buddy.pos.x, buddy.pos.y, this.trot, rig.reach + 6);
          if (d < rig.reach + 8) {
            this.stage = 1;
            this.t = 0;
            this.stop();
            rig.setPose(rig.bow());
            this.bark(0.6);
          }
        } else {
          this.face(buddy.pos.x, buddy.pos.y, dt);
          if (this.t > 1.1) {
            if (buddy.asleep || buddy.energy < 0.3 || !chance(0.35 + buddy.mind.social * 0.6)) {
              // Snubbed.
              this.enter('sit');
            } else {
              buddy.enter('flee', { buddy: this });
              this.enter('tag', { buddy });
            }
          }
        }
        break;
      }

      case 'flee': {
        const chaser = this.buddy;
        if (!chaser || chaser.state !== 'tag' || this.timer <= 0 || this.energy < 0.2) {
          if (chaser?.state === 'tag') chaser.enter('idle');
          this.enter('idle');
          break;
        }
        const d = this.dist(chaser.pos.x, chaser.pos.y);
        if (!this.goal || this.dist(this.goal.x, this.goal.y) < 6 || (d < 14 && chance(dt * 3))) {
          const away = Math.atan2(this.pos.x - chaser.pos.x, this.pos.y - chaser.pos.y) + rand(-1.3, 1.3);
          this.go(this.pos.x + Math.sin(away) * 34, this.pos.y + Math.cos(away) * 24, this.run * 0.94, 5);
        }
        break;
      }

      case 'tag': {
        const runner = this.buddy;
        if (!runner || runner.state !== 'flee' || this.timer <= 0) {
          this.enter('idle');
          break;
        }
        this.look = this.tmp3.set(runner.pos.x, 5, runner.pos.y);
        this.go(runner.pos.x, runner.pos.y, this.run, 1);
        if (this.dist(runner.pos.x, runner.pos.y) < rig.reach + 2 && this.t > 1.2) {
          // Tag. Swap roles and go again.
          const left = Math.min(this.timer, runner.timer) - 0.5;
          this.bark(0.5);
          runner.enter('tag', { buddy: this });
          this.enter('flee', { buddy: runner });
          runner.timer = this.timer = left;
          runner.t = -0.4;
          runner.speed = 0;
        }
        break;
      }
    }

    this.move(dt);
    this.animate(dt);
  }

  /**
   * Where to head right now in order to reach the goal. Usually that is the goal itself.
   * The tunnel is the one thing in the park big enough to need thinking about:
   *  - if it lies end-on between here and there, the way is straight through it;
   *  - if it is side-on in the way, the way is round whichever corner is quicker.
   */
  private waypoint(out: THREE.Vector2): THREE.Vector2 {
    const goal = this.goal!;
    const t = PARK.tunnel;
    const px = this.pos.x;
    const pz = this.pos.y;
    const dz = pz - t.z;
    const left = t.x - t.half;
    const right = t.x + t.half;
    const blocked = (ax: number, az: number, bx: number, bz: number, pad = 2) =>
      crossesBox(ax, az, bx, bz, t.x, t.z, t.half + pad, t.outer + pad);
    // `go` keeps goals out of the walls, so a goal within the tunnel's length and width is in the passage.
    const goalInside = goal.x > left && goal.x < right && Math.abs(goal.y - t.z) < t.inner;

    // Already in the passage, or in the lane just outside a mouth.
    if (Math.abs(dz) < t.inner && px > left - 3 && px < right + 3) {
      if (goalInside) return out.copy(goal);
      const outside = px <= left || px >= right;
      if (outside && !crossesBox(px, pz, goal.x, goal.y, t.x, t.z, t.half, t.outer + 2)) return out.copy(goal);
      // Standing in a mouth with the tunnel in the way is the same question as anywhere else
      // outside it (through, or round?), so it gets the same answer below. Deciding it here as
      // well let the two answers disagree, and a dog would circle in the mouth.
      if (!outside) {
        // Come out of whichever end makes the shorter trip. The wrong end means walking back round.
        // A dog already running one way keeps going unless the other end is clearly better,
        // so it never dithers in the middle.
        const going = Math.sin(this.heading) * this.speed;
        const via = (mouth: number, exit: number, dir: number) =>
          Math.abs(px - mouth) + Math.hypot(goal.x - exit, goal.y - t.z) + (blocked(exit, t.z, goal.x, goal.y) ? 2 * t.half + 2 * t.outer : 0) -
          (going * dir > 3 ? 14 : 0);
        return out.set(via(left, left - 4.5, -1) < via(right, right + 4.5, 1) ? left - 4.5 : right + 4.5, t.z);
      }
    }

    // Nothing in the way: go straight there. A dog brushing along a wall is inside the wider
    // margin already, so for it the test is whether the line cuts into the tunnel itself;
    // otherwise it would be sent off to a corner to reach a spot right beside it.
    const hugging = Math.abs(px - t.x) < t.half + 2.6 && Math.abs(dz) < t.outer + 2.6;
    if (!goalInside && !blocked(px, pz, goal.x, goal.y, hugging ? 1.9 : 2.6)) return out.copy(goal);

    // Is the way in through a mouth? Yes if the goal is in the passage, or if the tunnel lies
    // end-on between us: one of us off each end, neither far out to the side.
    let mouth = 0;
    if (goalInside) {
      const cost = (m: number, s: number) => Math.hypot(px - (m + s * 5), dz) + Math.abs(goal.x - m);
      mouth = cost(left, -1) <= cost(right, 1) ? -1 : 1;
    } else if (Math.abs(dz) < t.outer + 12 && Math.abs(goal.y - t.z) < t.outer + 12) {
      if (px < left && goal.x >= right) mouth = -1;
      else if (px > right && goal.x <= left) mouth = 1;
    }

    let destX = goal.x;
    let destZ = goal.y;
    if (mouth !== 0) {
      const edge = mouth < 0 ? left : right;
      const beyond = mouth < 0 ? px < left : px > right;
      // Lined up with the mouth: run in. Otherwise get lined up first.
      if (beyond && Math.abs(dz) < t.inner - 1.2) return goalInside ? out.copy(goal) : out.set(mouth < 0 ? right + 4.5 : left - 4.5, t.z);
      destX = edge + mouth * 5;
      destZ = t.z;
      if (!blocked(px, pz, destX, destZ)) return out.set(destX, destZ);
    }

    // Side-on: go round. Try each corner we can see and take the shorter way.
    const m = 5;
    let best = Infinity;
    out.set(destX, destZ);
    for (const cx of [left - m, right + m])
      for (const cz of [t.z - t.outer - m, t.z + t.outer + m]) {
        if (blocked(px, pz, cx, cz)) continue;
        // From that corner the place we want may still be hidden; if so the trip carries on to the next corner.
        const more = blocked(cx, cz, destX, destZ) ? 2 * t.outer + 2 * m : 0;
        const cost = Math.hypot(cx - px, cz - pz) + Math.hypot(destX - cx, destZ - cz) + more;
        if (cost < best) {
          best = cost;
          out.set(cx, cz);
        }
      }
    return out;
  }

  private move(dt: number) {
    if (this.state === 'tug' || this.state === 'tumble' || this.state === 'held') return;
    if (!this.goal) {
      this.speed = damp(this.speed, 0, 9, dt);
    } else {
      const d = Math.hypot(this.goal.x - this.pos.x, this.goal.y - this.pos.y);
      const aim = this.waypoint(this.tmp2);
      const detour = aim.x !== this.goal.x || aim.y !== this.goal.y;
      if (d < this.arrive && !detour) {
        this.speed = damp(this.speed, 0, 12, dt);
      } else {
        const diff = wrap(Math.atan2(aim.x - this.pos.x, aim.y - this.pos.y) - this.heading);
        const turn = (5.5 + 60 / (6 + this.speed)) * dt;
        this.heading += clamp(diff, -turn, turn);
        const facing = Math.max(0, Math.cos(diff));
        let want = this.goalSpeed * (0.2 + 0.8 * facing);
        // Ease in to the destination rather than skidding past it.
        if (!detour) want *= clamp(d / (this.arrive + 6), 0.35, 1);
        const accel = 95 * dt;
        this.speed += clamp(want - this.speed, -accel * 1.6, accel);
      }
    }
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.y += Math.cos(this.heading) * this.speed * dt;
    this.pos.x = clamp(this.pos.x, YARD.minX, YARD.maxX);
    this.pos.y = clamp(this.pos.y, YARD.minZ, YARD.maxZ);

    // --- The tunnel: run through the middle, never through the walls.
    const t = PARK.tunnel;
    const ox = this.pos.x - t.x;
    const oz = this.pos.y - t.z;
    const wasInside = this.inTunnel;
    this.inTunnel = Math.abs(ox) < t.half && Math.abs(oz) < t.inner;
    if (this.inTunnel) {
      // Ease toward the middle, and duck.
      const room = t.inner - 2.6;
      this.pos.y = t.z + clamp(oz, -room, room);
      this.rig.target.y = this.rig.legLen - 1.5;
      this.rig.target.headY = -2.4;
      this.rig.target.headPitch = -0.15;
    } else {
      if (wasInside) {
        this.rig.target.y = this.rig.legLen;
        this.rig.target.headY = 0;
        this.rig.target.headPitch = 0;
        this.excite = Math.min(1, this.excite + 0.4);
      }
      // Touching a wall from outside: step back out the short way, which lets a dog slide
      // along the wall instead of stopping dead against it. The mouths are left open.
      const r = 2.2;
      const inX = t.half + r - Math.abs(ox);
      const inZ = t.outer + r - Math.abs(oz);
      const atMouth = Math.abs(oz) < t.inner;
      if (inX > 0 && inZ > 0 && !atMouth) {
        if (inZ < inX || Math.abs(ox) < t.half) this.pos.y = t.z + Math.sign(oz || 1) * (t.outer + r);
        else this.pos.x = t.x + Math.sign(ox || 1) * (t.half + r);
      }
    }

    // --- The hurdle: anything crossing the bar jumps it.
    const h = PARK.hurdle;
    if (Math.abs(this.pos.y - h.z) < h.half && this.rig.air <= 0.01) {
      const gap = h.x - this.pos.x;
      const closing = Math.sin(this.heading) * this.speed * Math.sign(gap);
      // Take off about a third of a second out, so the top of the jump is over the bar.
      // A dog that is only ambling picks up speed for it rather than walking into the bar.
      if (closing > 1.5 && Math.abs(gap) < Math.max(3, closing * 0.3)) {
        this.hop(44);
        this.speed = Math.max(this.speed, 20);
      }
    }

    // Walk around the solid things rather than through them.
    for (const o of OBSTACLES) {
      const dx = this.pos.x - o.x;
      const dz = this.pos.y - o.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const min = o.r + 2.4;
      if (d >= min) continue;
      const push = min - d;
      const nx = dx / d;
      const nz = dz / d;
      // Push straight out, plus a little sideways so a head-on approach slides round.
      const side = Math.sin(this.heading) * nz - Math.cos(this.heading) * nx > 0 ? 1 : -1;
      this.pos.x += nx * push + nz * side * push * 0.6;
      this.pos.y += nz * push - nx * side * push * 0.6;
    }
  }

  private animate(dt: number) {
    const rig = this.rig;
    const top = this.mind.speed;
    const pace = Math.abs(this.speed);

    // Running costs energy; standing around gives a little back.
    const effort = pace / top;
    this.energy = clamp(this.energy - effort * effort * dt * 0.05 * (1.35 - this.mind.stamina) + dt * 0.004, 0, 1);
    this.exert = damp(this.exert, effort, effort > this.exert ? 0.9 : 0.22, dt);
    this.excite = Math.max(0, this.excite - dt * 0.12);

    rig.gaitPhase += (this.speed * dt * 0.44) / rig.scale;
    rig.gaitAmp = damp(rig.gaitAmp, Math.max(clamp(pace / 10, 0, 1), this.paddle), 12, dt);
    rig.gallop = damp(rig.gallop, clamp((pace - 15) / 12, 0, 1), 8, dt);
    rig.pant = this.asleep ? 0 : clamp((this.exert - 0.25) * 2.2 + (0.35 - this.energy) * 2, 0, 1);
    // Tails: a happy dog standing still wags wide; a dog at full tilt, or with its teeth in a toy,
    // holds its tail out and barely moves it. Never faster than about three wags a second.
    const steady = 1 - 0.75 * clamp(pace / 14, 0, 1);
    const happy = this.state === 'tug' ? 0.3 : 0.12 + 0.7 * this.excite;
    const wag = this.asleep ? 0 : this.state === 'alert' ? 0.05 : happy * steady;
    rig.wag = damp(rig.wag, wag, 6, dt);
    rig.wagHz = damp(rig.wagHz, this.state === 'tug' ? 2 : 1.5 + 1.4 * this.excite, 4, dt);

    // Hops and jumps. (A dog being carried is held up by the hand, not by physics.)
    if (this.state !== 'held' && (this.airV !== 0 || rig.air > 0)) {
      rig.air += this.airV * dt;
      this.airV -= 120 * dt;
      if (rig.air <= 0) {
        rig.air = 0;
        this.airV = 0;
      }
    }

    // Turn the head toward whatever has their attention.
    if (this.look && this.state !== 'sniff' && this.state !== 'drink' && this.state !== 'chew') {
      const dx = this.look.x - this.pos.x;
      const dz = this.look.z - this.pos.y;
      const flat = Math.hypot(dx, dz);
      const base = this.state === 'beg' || this.state === 'wait' ? 0.1 : 0;
      rig.target.headYaw = clamp(wrap(Math.atan2(dx, dz) - this.heading), -1.15, 1.15);
      if (this.state !== 'pet') rig.target.headPitch = clamp(base + Math.atan2(this.look.y - 9 * rig.scale, flat + 4), -0.5, 0.85);
    } else if (this.state !== 'sniff' && this.state !== 'chew') {
      rig.target.headYaw = damp(rig.target.headYaw, 0, 6, dt);
    }

    rig.root.position.set(this.pos.x, 0, this.pos.y);
    rig.root.rotation.y = this.heading;
    rig.update(dt);

    if (this.carrying && this.carrying.state === 'carried') {
      rig.mouthWorld(this.carrying.pos);
      this.carrying.yaw = this.heading;
    }
  }

  /** Called by the world while this dog is in a tug of war. */
  pulled(x: number, z: number, heading: number, dt: number, strain: number) {
    // Ease into position so the start of a tug doesn't teleport anyone.
    const k = 1 - Math.exp(-16 * dt);
    this.pos.x += (clamp(x, YARD.minX, YARD.maxX) - this.pos.x) * k;
    this.pos.y += (clamp(z, YARD.minZ, YARD.maxZ) - this.pos.y) * k;
    this.heading += wrap(heading - this.heading) * k;
    this.speed = -6 * strain;
    this.energy = Math.max(0, this.energy - dt * 0.025 * (1.3 - this.mind.stamina));
    this.rig.target.y = this.rig.legLen - 0.8 - strain * 0.7;
    this.rig.target.pitch = -0.2 - strain * 0.16;
    this.animate(dt);
  }

  rested() {
    this.tugRest = 4;
  }
}

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------

interface Tug {
  a: Dog;
  b: Dog;
  toy: Toy;
  center: THREE.Vector2;
  angle: number;
  /** How far the toy has been dragged toward `b`. */
  offset: number;
  t: number;
  duration: number;
  seed: number;
}

export class World {
  readonly dogs: Dog[];
  readonly toys: Toy[];
  readonly group = new THREE.Group();
  tug: Tug | null = null;
  /** Something every dog should be shouting at: a squirrel up the tree, or the hydrant going off. */
  rally: { kind: 'squirrel' | 'spray'; x: number; z: number; lookY: number; radius: number; t: number } | null = null;
  /** Two butterflies, wandering. */
  readonly flies = [new THREE.Vector3(), new THREE.Vector3()];
  private squirrelIn = rand(18, 32);
  time = 0;
  /** Seconds of doorbell chaos left. Runs negative afterwards. */
  commotion = -10;
  readonly pointer = { active: false, ground: new THREE.Vector3(), held: null as Toy | null, heldDog: null as Dog | null };
  /** Where fetched toys get dropped: front and centre, at the person's feet. */
  private readonly spot = new THREE.Vector2();
  get returnSpot() {
    return this.spot.set(PARK.lawn.x, PARK.lawn.z);
  }
  /** Where the hand is: the toy or dog being carried eases toward this. */
  readonly holdTarget = new THREE.Vector3();
  private readonly holdVel = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  constructor(readonly hooks: SimHooks) {
    this.dogs = DOGS.map((profile, i) => new Dog(profile, i, this));
    this.toys = [new Toy('ball'), new Toy('rope'), new Toy('disc'), new Toy('bone')];

    // Dogs and toys start out on the open lawn, wherever the park has put it.
    const lawn = PARK.lawn;
    const starts: [number, number, number][] = [[lawn.x - 16, lawn.z - 5, 0.5], [lawn.x + 15, lawn.z - 7, -0.6], [lawn.x + 2, lawn.z - 2, 0.2]];
    this.dogs.forEach((dog, i) => {
      dog.pos.set(starts[i][0], starts[i][1]);
      dog.heading = starts[i][2];
      dog.enter(i === 1 ? 'sit' : 'idle');
      this.group.add(dog.rig.root);
    });
    const toySpots: [number, number][] = [[lawn.x - 13, lawn.z - 2], [lawn.x + 1, lawn.z - 5], [lawn.x + 14, lawn.z - 1], [PARK.sand.x, PARK.sand.z]];
    this.toys.forEach((toy, i) => {
      toy.pos.set(toySpots[i][0], toy.radius, toySpots[i][1]);
      toy.yaw = rand(-0.6, 0.6);
      this.group.add(toy.mesh);
    });
  }

  /** Is some dog already on its way to this toy? */
  claimed(toy: Toy) {
    return this.dogs.some((d) => (d.state === 'chase' && d.toy === toy) || d.carrying === toy);
  }

  // ---- The person's hand ---------------------------------------------------

  grab(toy: Toy) {
    if (this.tug?.toy === toy) this.endTug(null);
    toy.carrier?.release();
    if (toy.carrier) toy.carrier.carrying = null;
    for (const d of this.dogs) if (d.carrying === toy) d.carrying = null;
    toy.state = 'held';
    toy.carrier = null;
    toy.holdId++;
    toy.hot = 0;
    this.pointer.held = toy;
    this.holdTarget.copy(toy.pos);
    this.holdVel.set(0, 0, 0);
    this.hooks.sound('pop', 1, 0.5);
  }

  moveHeld(x: number, y: number, z: number) {
    this.holdTarget.set(clamp(x, YARD.minX - 4, YARD.maxX + 4), y, clamp(z, YARD.minZ - 2, YARD.maxZ + 6));
  }

  /** Let go. A fast hand throws; a slow one just drops it among the dogs. Says which it was. */
  letGo(): boolean {
    const toy = this.pointer.held;
    if (!toy) return false;
    this.pointer.held = null;
    const v = this.holdVel;
    const flat = Math.hypot(v.x, v.z);
    const scale = flat > 150 ? 150 / flat : 1;
    toy.drop(v.x * scale, flat < 14 ? 0 : clamp(flat * 0.34, 8, 48), v.z * scale);
    toy.hot = 14;

    // Who goes after it? Anyone begging for it, most dogs with nothing better to do,
    // and sometimes a dog who was only tagging along after someone else's toy.
    const distractible = new Set(['pursue', 'cheer', 'zoom', 'flee', 'tag', 'invite', 'flutter', 'dig', 'gawk']);
    let going = 0;
    let fallback: Dog | null = null;
    for (const dog of this.dogs) {
      if (dog.asleep || dog.state === 'tug' || dog.state === 'alert' || dog.state === 'door' || dog.energy < 0.12) continue;
      const begging = dog.state === 'beg' || dog.state === 'wait';
      const free = !dog.busy && !dog.carrying;
      const tempted = distractible.has(dog.state) && !dog.carrying;
      if (begging || (free && chance(dog.mind.toyDrive * 0.8)) || (tempted && chance(dog.mind.toyDrive * 0.6))) {
        dog.enter('chase', { toy });
        going++;
      } else if (!dog.carrying && (!fallback || dog.mind.toyDrive > fallback.mind.toyDrive)) {
        fallback = dog;
      }
    }
    // A throw should never be met with total indifference.
    if (going === 0 && fallback) fallback.enter('chase', { toy });
    return flat >= 14;
  }

  ringBell() {
    this.hooks.sound('bell');
    this.commotion = 7.5;
    for (const dog of this.dogs) {
      if (dog.state === 'door' || dog.state === 'alert') {
        dog.excite = 1;
        continue;
      }
      dog.hearBell(dog.mind.reaction + rand(0, 0.18) + (dog.asleep ? 0.6 : 0));
    }
  }

  /** The doorbell reached this dog's ears. */
  startle(dog: Dog) {
    if (dog.state === 'held') {
      // Can't run to the door from up here, but can certainly shout about it.
      dog.bark(1);
      return;
    }
    if (this.tug && (this.tug.a === dog || this.tug.b === dog)) this.endTug(null);
    dog.release(rand(-3, 3), 7, rand(-3, 3));
    if (dog.asleep) dog.hop(14);
    dog.enter('alert');
  }

  /** A squirrel shows itself in the tree. Unforgivable. */
  spotSquirrel() {
    if (this.rally || this.commotion > 0) return;
    this.rally = { kind: 'squirrel', x: PARK.treeBase.x, z: PARK.treeBase.z, lookY: PARK.squirrel.y, radius: 6, t: 7 };
    this.hooks.sound('chitter');
    this.muster();
  }

  /** The hydrant goes off like a fountain for a few seconds. */
  spray() {
    if (this.rally || this.commotion > 0) return;
    this.rally = { kind: 'spray', x: PARK.hydrant.x, z: PARK.hydrant.z, lookY: 9, radius: 7.5, t: 6 };
    this.hooks.sound('spray');
    this.muster();
  }

  private muster() {
    const droppable = new Set(['zoom', 'flee', 'tag', 'flutter', 'dig', 'agility', 'splash', 'pursue']);
    let first = true;
    for (const dog of this.dogs) {
      if (dog.asleep || dog.state === 'held' || dog.state === 'tug' || dog.carrying) continue;
      if (dog.busy && !droppable.has(dog.state)) continue;
      dog.enter('rally');
      if (first) this.hooks.bubble(dog, '!', 'alert');
      first = false;
    }
  }

  /** A dog has finished digging. The first few times, there is something down there. */
  dug(dog: Dog) {
    const bone = this.toys.find((t) => t.state === 'buried');
    if (!bone || !chance(0.7)) return;
    bone.mesh.visible = true;
    bone.pos.set(dog.pos.x, 1, dog.pos.y);
    bone.drop(rand(-6, 6), 30, rand(6, 12));
    bone.hot = 8;
    this.hooks.bubble(dog, '!', 'alert');
    this.hooks.sound('pop', 1.2, 0.6);
    for (const other of this.dogs) {
      if (other === dog || other.busy || other.asleep) continue;
      if (chance(other.mind.toyDrive)) other.enter('chase', { toy: bone });
    }
  }

  /** Scoop a dog up. It drops whatever it had and the others come to watch. */
  lift(dog: Dog) {
    if (this.pointer.heldDog) return;
    if (this.tug && (this.tug.a === dog || this.tug.b === dog)) this.endTug(null);
    dog.release(rand(-3, 3), 5, rand(-3, 3));
    this.pointer.heldDog = dog;
    this.holdTarget.set(dog.pos.x, LIFT, dog.pos.y);
    dog.enter('held');
    this.hooks.bubble(dog, '!', 'alert');
    this.hooks.sound('pop', 0.8, 0.5);
    for (const other of this.dogs) {
      if (other === dog || other.busy || other.asleep) continue;
      if (chance(0.35 + other.mind.social * 0.6)) other.enter('gawk');
    }
  }

  /** Put the carried dog down where it is. */
  setDown() {
    const dog = this.pointer.heldDog;
    if (!dog) return;
    this.pointer.heldDog = null;
    dog.pos.x = clamp(dog.pos.x, YARD.minX, YARD.maxX);
    dog.pos.y = clamp(dog.pos.y, YARD.minZ, YARD.maxZ);
    dog.enter('drop');
  }

  /** A dog that was put down has its feet back under it. What now depends on where it landed. */
  landed(dog: Dog) {
    const bed = BEDS[dog.id];
    if (Math.hypot(dog.pos.x - bed.x, dog.pos.y - bed.z) < 6) {
      // Tucked into its own bed.
      dog.enter(dog.energy < 0.75 ? 'nap' : 'lie');
    } else if (Math.hypot(dog.pos.x - BOWL.x, dog.pos.y - (BOWL.z - 3)) < dog.rig.reach + 4) {
      dog.enter('drink');
    } else if (dog.energy > 0.5 && chance(0.3 + dog.mind.social * 0.3)) {
      // Freedom!
      dog.enter('zoom');
    } else {
      dog.enter('idle');
    }
  }

  pet(dog: Dog) {
    this.hooks.bubble(dog, '♥', 'love');
    dog.excite = 1;
    if (!dog.busy && dog.state !== 'wait') {
      const wasAsleep = dog.asleep;
      dog.enter('pet');
      if (wasAsleep) dog.energy = Math.max(dog.energy, 0.5);
    } else if (dog.asleep) {
      dog.enter('pet');
    }
  }

  // ---- Toys changing hands -------------------------------------------------

  /** A toy has stopped being "in play". */
  settle(toy: Toy) {
    toy.hot = 0;
  }

  /** `dog` got its mouth on a loose toy. */
  grabbed(dog: Dog, toy: Toy, fetching: boolean) {
    this.hooks.sound('squeak', toy.kind === 'ball' ? 1.2 : 1, 0.7);
    dog.excite = 1;

    // If someone else was right there too, they both have it.
    const rival = this.dogs.find(
      (d) =>
        d !== dog &&
        d.state === 'chase' &&
        d.toy === toy &&
        Math.hypot(d.pos.x - dog.pos.x, d.pos.y - dog.pos.y) < dog.rig.reach + d.rig.reach + 4,
    );
    dog.take(toy);
    if (rival && toy.tuggable && fetching) {
      this.startTug(dog, rival, toy);
      return;
    }
    this.carryOff(dog, fetching);
  }

  /** Decide what a dog does with the toy it now has all to itself. */
  private carryOff(dog: Dog, fetching: boolean) {
    const followed = this.dogs.some((d) => d !== dog && (d.state === 'chase' || d.state === 'pursue'));
    let purpose: 'return' | 'keep' | 'bed' = 'return';
    if (chance(dog.mind.keeper * (followed ? 0.75 : 0.4))) purpose = followed ? 'keep' : 'bed';
    if (!fetching && purpose === 'keep') purpose = 'return';
    dog.enter('carry', { purpose });
  }

  startTug(holder: Dog, challenger: Dog, toy: Toy) {
    if (this.tug) return;
    holder.carrying = null;
    challenger.carrying = null;
    toy.state = 'tug';
    toy.carrier = null;
    const center = new THREE.Vector2((holder.pos.x + challenger.pos.x) / 2, (holder.pos.y + challenger.pos.y) / 2);
    this.tug = {
      a: holder,
      b: challenger,
      toy,
      center,
      angle: Math.atan2(challenger.pos.x - holder.pos.x, challenger.pos.y - holder.pos.y),
      offset: 0,
      t: 0,
      duration: rand(3.2, 6),
      seed: rand(0, 100),
    };
    holder.enter('tug', { buddy: challenger });
    challenger.enter('tug', { buddy: holder });
    this.hooks.sound('growl', 1, 0.5);
    this.hooks.tugStarted?.();
    for (const d of this.dogs) {
      if (d === holder || d === challenger || d.asleep) continue;
      if (d.state === 'chase' || d.state === 'pursue' || (!d.busy && chance(d.mind.social))) d.enter('cheer');
    }
  }

  private updateTug(dt: number) {
    const tug = this.tug;
    if (!tug) return;
    const { a, b, toy } = tug;
    tug.t += dt;

    // Each dog pulls in bursts. Whoever is pulling harder right now drags the toy their way.
    const burst = (d: Dog, k: number) =>
      d.mind.strength * (0.55 + 0.45 * d.energy) * (0.7 + 0.6 * Math.max(0, Math.sin(tug.t * (2.1 + k) + tug.seed * (k + 1))));
    const pa = burst(a, 0.37);
    const pb = burst(b, 0.83);
    tug.offset += (pb - pa) * 9 * dt;
    tug.angle += Math.sin(tug.t * 0.9 + tug.seed) * 0.55 * dt;

    const ax = Math.sin(tug.angle);
    const az = Math.cos(tug.angle);
    const cx = clamp(tug.center.x + ax * tug.offset, YARD.minX + 6, YARD.maxX - 6);
    const cz = clamp(tug.center.y + az * tug.offset, YARD.minZ + 6, YARD.maxZ - 6);
    const stretch = 0.3 * Math.sin(tug.t * 13);
    const gapA = a.rig.reach + toy.grip + stretch;
    const gapB = b.rig.reach + toy.grip - stretch;
    a.pulled(cx - ax * gapA, cz - az * gapA, tug.angle, dt, pa);
    b.pulled(cx + ax * gapB, cz + az * gapB, tug.angle + Math.PI, dt, pb);

    // The toy hangs between the two mouths.
    a.rig.mouthWorld(toy.pos);
    toy.pos.add(b.rig.mouthWorld(this.scratch)).multiplyScalar(0.5);
    toy.pos.y += 0.15 * Math.sin(tug.t * 21);
    toy.yaw = tug.angle + Math.PI / 2 + Math.sin(tug.t * 17) * 0.12;
    if (chance(dt * 0.7)) this.hooks.sound('growl', rand(0.8, 1.2), 0.35);

    if (tug.t > tug.duration || Math.abs(tug.offset) > 11) {
      this.endTug(tug.offset + rand(-1, 1) > 0 ? b : a);
    }
  }

  /** Pass the winner, or null if it was broken up. */
  endTug(winner: Dog | null) {
    const tug = this.tug;
    if (!tug) return;
    this.tug = null;
    const { a, b, toy } = tug;
    a.rig.shake = 0;
    b.rig.shake = 0;
    if (!winner) {
      toy.drop(0, 8, 0);
      if (a.state === 'tug') a.enter('idle');
      if (b.state === 'tug') b.enter('idle');
    } else {
      const loser = winner === a ? b : a;
      winner.take(toy);
      winner.rested();
      loser.rested();
      winner.hop(18);
      this.hooks.sound('squeak', 1, 0.6);
      loser.enter('tumble', { buddy: winner });
      // Winners of a hard-fought toy tend to show it off before bringing it back.
      winner.enter('carry', { purpose: chance(0.35 + winner.mind.keeper * 0.5) ? 'keep' : 'return' });
    }
    for (const d of this.dogs) {
      if (d.state === 'cheer') {
        if (winner) d.enter('pursue', { buddy: winner });
        else d.enter('idle');
      }
    }
  }

  // ---- Frame ---------------------------------------------------------------

  update(dt: number) {
    this.time += dt;
    this.commotion -= dt;

    // Butterflies drift in slow loops over the grass.
    this.flies.forEach((fly, i) => {
      const t = this.time * (0.21 + i * 0.07) + i * 4;
      const w = (YARD.maxX - YARD.minX) * 0.36;
      const d = (YARD.maxZ - YARD.minZ) * 0.36;
      fly.set(
        Math.sin(t) * w + Math.sin(t * 2.7 + i) * 6,
        6 + Math.sin(this.time * 2.1 + i * 2) * 1.8,
        (YARD.minZ + YARD.maxZ) / 2 + Math.cos(t * 1.3) * d + Math.cos(t * 3.1) * 4,
      );
    });

    // The squirrel turns up by itself every so often.
    this.squirrelIn -= dt;
    if (this.squirrelIn <= 0) {
      this.squirrelIn = rand(55, 95);
      if (!this.pointer.held && !this.pointer.heldDog && !this.tug) this.spotSquirrel();
    }
    if (this.rally) {
      this.rally.t -= dt;
      if (this.rally.kind === 'spray') this.hooks.burst('water', this.rally.x, 8, this.rally.z, 2, 1.5);
      if (this.rally.t <= 0) this.rally = null;
    }

    // A toy in the hand: ease it toward the cursor and keep track of how fast it is moving.
    const held = this.pointer.held;
    if (held) {
      const before = this.holdVel.clone();
      const prev = held.pos.clone();
      held.pos.lerp(this.holdTarget, 1 - Math.exp(-22 * dt));
      const inst = held.pos.clone().sub(prev).divideScalar(Math.max(dt, 1e-4));
      this.holdVel.copy(before).lerp(inst, 1 - Math.exp(-14 * dt));

      for (const dog of this.dogs) {
        if ((dog.busy && !dog.asleep) || dog.state === 'beg') continue;
        const holdKey = held.holdId * 10 + this.toys.indexOf(held);
        if (dog.decidedHold === holdKey) continue;
        dog.decidedHold = holdKey;
        if (dog.asleep ? chance(0.35) : dog.energy > 0.12 && chance(0.45 + dog.mind.toyDrive * 0.55)) {
          dog.release();
          dog.enter('beg');
        }
      }
    }

    this.updateTug(dt);
    for (const dog of this.dogs) dog.update(dt);

    // Keep dogs from standing inside each other.
    for (let i = 0; i < this.dogs.length; i++)
      for (let j = i + 1; j < this.dogs.length; j++) {
        const a = this.dogs[i];
        const b = this.dogs[j];
        if (a.state === 'tug' && b.state === 'tug') continue;
        if (a.state === 'held' || b.state === 'held' || a.state === 'drop' || b.state === 'drop') continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dz) || 0.01;
        const min = 6.5;
        if (d < min) {
          const push = ((min - d) / 2) * Math.min(1, dt * 12);
          const ka = a.state === 'tug' || a.asleep ? 0 : 1;
          const kb = b.state === 'tug' || b.asleep ? 0 : 1;
          a.pos.x -= (dx / d) * push * ka;
          a.pos.y -= (dz / d) * push * ka;
          b.pos.x += (dx / d) * push * kb;
          b.pos.y += (dz / d) * push * kb;
        }
      }

    for (const toy of this.toys) {
      if (toy.state === 'buried') continue;
      toy.update(dt, this.hooks);
      // A toy that comes to rest inside something solid gets nudged back out where it can be reached.
      if (toy.state !== 'free' || toy.airborne) continue;
      const tn = PARK.tunnel;
      if (Math.abs(toy.pos.x - tn.x) < tn.half && Math.abs(toy.pos.z - tn.z) < tn.outer + 1) {
        // Came to rest on or under the tunnel: roll it out of the nearer mouth.
        toy.pos.x = tn.x + Math.sign(toy.pos.x - tn.x || 1) * (tn.half + 2);
      }
      for (const o of OBSTACLES) {
        const dx = toy.pos.x - o.x;
        const dz = toy.pos.z - o.z;
        const d = Math.hypot(dx, dz) || 0.01;
        const min = o.r + toy.radius + 0.5;
        if (d < min) {
          toy.pos.x += (dx / d) * (min - d);
          toy.pos.z += (dz / d) * (min - d);
        }
      }
    }
  }
}
