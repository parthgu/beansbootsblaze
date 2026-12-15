import * as THREE from 'three';
import type { DogId } from '../data/dogs';
import { Sounds } from './audio';
import { Particles } from './particles';
import { HOLD_Y, World, type BubbleKind, type Dog, type Toy } from './sim';
import { addLights, makeRenderer } from './stage';
import { BEDS, BELL, FOOTPRINTS, OBSTACLES, PARK, ROOF, YARD, buildYard, type Yard } from './yard';

interface Bubble {
  el: HTMLElement;
  dog: Dog;
  kind: BubbleKind;
  dx: number;
}

type Pick = { kind: 'toy'; toy: Toy } | { kind: 'bell' | 'tree' | 'hydrant' } | { kind: 'dog'; dog: Dog } | null;
type HintKind = 'toy' | 'bell' | 'tree' | 'hydrant';

const WATER = [0x9fe0f2, 0xc4eef8, 0xffffff];
const SAND = [0xf4dfa8, 0xead28f, 0xd9a066];

export interface PlaygroundOptions {
  /** Leave room at the top of the canvas (0..1 of its height) for a heading. */
  headroom?: number;
  /** And at the bottom, for buttons laid over the lawn. The dogs keep to the grass above it. */
  footroom?: number;
  onFirstPlay?: () => void;
  /**
   * The pointer is over nothing in the park: open sky or plain grass. The heading sits
   * behind the canvas, so this is how it finds out it is being touched.
   */
  onElsewhere?: (x: number, y: number, pressed: boolean) => void;
}

/**
 * Draws the yard and turns clicks and drags into things the dogs can react to.
 * All behaviour lives in sim.ts; this file is the camera, the hand, and the speech bubbles.
 */
export class Playground {
  readonly world: World;
  readonly sounds = new Sounds();

  private canvas = document.createElement('canvas');
  private overlay = document.createElement('div');
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 10, 1400);
  private camHome = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private sway = new THREE.Vector2();
  private swayGoal = new THREE.Vector2();
  private yard: Yard;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private bubbles: Bubble[] = [];
  private particles = new Particles();
  private flies: THREE.Group[] = [];
  private tags = new Map<Dog, HTMLElement>();
  private hints: { el: HTMLElement; at: () => THREE.Vector3; kind: HintKind }[] = [];
  private pressed: Pick = null;
  private pressAt = { x: 0, y: 0 };
  private liftTimer = 0;
  private hovered: Dog | null = null;
  private raf = 0;
  private last = 0;
  private running = false;
  private visible = true;
  private bellPulse = 0;
  private width = 0;
  private height = 0;
  private played = false;
  private observers: (() => void)[] = [];
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly v = new THREE.Vector3();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(
    private host: HTMLElement,
    private opts: PlaygroundOptions = {},
  ) {
    this.canvas.className = 'yard-canvas';
    this.overlay.className = 'yard-overlay';
    host.append(this.canvas, this.overlay);

    this.renderer = makeRenderer(this.canvas);
    const sun = addLights(this.scene, 120);
    sun.position.set(-58, 96, 40);
    sun.target.position.set(0, 0, 22);
    this.yard = buildYard();
    this.scene.add(this.yard.group);
    // Fit the camera first: where the dogs and toys start depends on what is in view.
    this.resize();

    this.world = new World({
      bubble: (dog, text, kind) => this.bubble(dog, text, kind),
      burst: (kind, x, y, z, count, power) => this.particles.emit(x, y, z, kind === 'water' ? WATER : SAND, count, power),
      sound: (name, pitch, volume, who) => this.sounds.play(name, pitch, volume, who),
    });
    this.scene.add(this.world.group);
    this.scene.add(this.particles.mesh);

    // Butterflies: two wings each, flapping.
    for (const color of [0xffd25e, 0xffffff]) {
      const fly = new THREE.Group();
      const wing = new THREE.PlaneGeometry(1.5, 1.1);
      wing.translate(0.75, 0, 0);
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(wing, mat);
        mesh.scale.x = side;
        mesh.rotation.x = -Math.PI / 2;
        fly.add(mesh);
      }
      this.scene.add(fly);
      this.flies.push(fly);
    }

    for (const dog of this.world.dogs) {
      const tag = document.createElement('span');
      tag.className = 'yard-tag';
      tag.textContent = dog.profile.name;
      tag.style.setProperty('--accent', dog.profile.accent);
      this.overlay.append(tag);
      this.tags.set(dog, tag);
    }
    this.overlay.classList.add('is-intro');
    window.setTimeout(() => this.overlay.classList.remove('is-intro'), 9000);

    for (const toy of this.world.toys) {
      if (toy.state !== 'buried') this.addHint('toy', () => toy.pos, toy.kind === 'disc' ? 'drag me' : '');
    }
    this.addHint('bell', () => BELL, 'ring me');
    const hydrantTop = new THREE.Vector3();
    this.addHint('hydrant', () => hydrantTop.set(PARK.hydrant.x, 5, PARK.hydrant.z), '');
    this.addHint('tree', () => PARK.squirrel, '');

    this.bind();
    this.start();

    if (process.env.NODE_ENV !== 'production') Object.assign(window, { __yard: this, __beds: BEDS, __PARK: PARK, __YARD: YARD, __OBS: OBSTACLES, __LAYOUT: FOOTPRINTS });
  }

  // ---- Lifecycle -----------------------------------------------------------

  private start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  dispose() {
    this.stop();
    window.clearTimeout(this.liftTimer);
    for (const off of this.observers) off();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.canvas.remove();
    this.overlay.remove();
  }

  /** Change how much room is kept clear at the top, e.g. when the heading above reflows. */
  setHeadroom(value: number) {
    if (Math.abs((this.opts.headroom ?? 0) - value) < 0.005) return;
    this.opts.headroom = value;
    this.resize();
  }

  // ---- The buttons under the park ---------------------------------------------

  /** True while the dogs are too busy with one commotion to notice another. */
  get busy() {
    return this.world.commotion > 0 || !!this.world.rally;
  }

  ringBell() {
    this.sounds.unlock();
    this.world.ringBell();
    this.bellPulse = 1;
    this.clearHints('bell');
    this.firstPlay();
  }

  spotSquirrel() {
    this.sounds.unlock();
    this.world.spotSquirrel();
    this.clearHints('tree');
    this.firstPlay();
  }

  spray() {
    this.sounds.unlock();
    this.world.spray();
    this.clearHints('hydrant');
    this.firstPlay();
  }

  /** Run the simulation ahead without drawing. Handy for tests. */
  skip(seconds: number) {
    for (let i = 0; i < seconds * 60; i++) this.world.update(1 / 60);
  }

  // ---- Layout --------------------------------------------------------------

  /**
   * Point the camera at the meadow. The meadow has no edges, so there is nothing to "fit":
   * instead we decide how much of it to show. Wide screens see a wide stretch of grass;
   * a phone sees a narrower one, with the dogs kept at a size worth looking at.
   */
  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    // Sizing a canvas empties it, even to the size it already is, so only when it has changed.
    if (w !== this.width || h !== this.height) this.renderer.setSize(w, h, false);
    this.width = w;
    this.height = h;
    const cam = this.camera;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();

    // Landscape screens get a slightly wider view, which leaves more lawn in front of the house.
    const halfWidth = THREE.MathUtils.clamp(34 + 24 * cam.aspect, 42, 74) * (cam.aspect > 1.15 ? 1.1 : 1);
    this.yard.layout(halfWidth);

    const pitch = 0.54;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const target = new THREE.Vector3(0, 0, 0);
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const aim = (dist: number) => {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld();
    };
    const groundAt = (x: number, y: number) => {
      this.raycaster.setFromCamera(this.ndc.set(x, y), cam);
      return this.raycaster.ray.intersectPlane(ground, hit) ? hit : hit.set(0, 0, 0);
    };

    const FRONT = -(1 - 2 * (this.opts.footroom ?? 0.1)); // how far down the screen the play area reaches
    const top = 0.9 - (this.opts.headroom ?? 0) * 2;
    /** Frame a stretch of park `view` wide (half-width), and say how far forward the grass then runs. */
    const frame = (view: number) => {
      target.set(0, 0, 0);
      // 1. Distance: far enough back that the front of the play area is `view` wide.
      let near = 30;
      let far = 1200;
      for (let i = 0; i < 24; i++) {
        const mid = (near + far) / 2;
        aim(mid);
        if (Math.abs(groundAt(0.93, FRONT).x) < view) near = mid;
        else far = mid;
      }
      const dist = far;

      // 2. Slide forward or back so the tallest thing under the heading (the roof, or a treetop)
      //    stops just short of it. Trees out at the edges of the screen may stand taller:
      //    there is no text there for them to run into.
      const highest = () => {
        let y = -Infinity;
        for (const point of this.yard.tops) {
          hit.copy(point).project(cam);
          if (Math.abs(hit.x) < 0.84) y = Math.max(y, hit.y);
        }
        return Number.isFinite(y) ? y : hit.copy(ROOF).project(cam).y;
      };
      const perUnit = (dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / Math.sin(pitch);
      for (let i = 0; i < 10; i++) {
        aim(dist);
        target.z -= (highest() - top) * perUnit;
      }
      // A tree can slip into view as the scene slides, so finish by only ever moving down.
      for (let i = 0; i < 4; i++) {
        aim(dist);
        const over = highest() - top;
        if (over > 0.002) target.z -= over * perUnit;
      }
      // …unless that leaves more lawn in front than the dogs can use (a tall phone screen),
      // in which case show more sky instead.
      aim(dist);
      const front = groundAt(0, FRONT).z;
      if (front > 74) target.z -= front - 74;
      aim(dist);
      return groundAt(0, FRONT).z;
    };
    // A short, wide window leaves too little grass in front of the house once the roof is tucked
    // under the heading. Rather than squash the park into one row, step back until there is
    // room for all of it: everything gets a little smaller, and nothing falls off the bottom.
    const ENOUGH = this.yard.depthWanted(halfWidth) + 3; // the play area stops 3 short of the bottom of the view
    let view = halfWidth;
    let front = frame(view);
    for (let i = 0; i < 60 && front < ENOUGH && view < halfWidth * 3.2; i++) {
      view *= 1.025;
      front = frame(view);
    }

    // 3. Raise or sink the distant hills so they rise to the roofline and no further,
    //    which keeps the sky behind the heading clear whatever shape the window is.
    let lo = -400;
    let hi = 200;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      hit.copy(this.yard.hillTop).setY(this.yard.hillTop.y + mid).project(cam);
      if (hit.y < top - 0.02) lo = mid;
      else hi = mid;
    }
    this.yard.hills.position.y = lo;

    this.camHome.copy(cam.position);
    this.camTarget.copy(target);
    YARD.minX = -halfWidth;
    YARD.maxX = halfWidth;
    YARD.maxZ = Math.max(YARD.minZ + 26, groundAt(0, FRONT).z - 3);
    this.yard.arrange(halfWidth, YARD.maxZ);

    // The browser reports a new size after this frame's drawing is done and just before it
    // shows the page. Waiting for the next frame would show the emptied canvas for one, which
    // is a flicker; several in a row (a window being dragged) is the park blinking on and off.
    if (this.world) this.draw();
  }

  // ---- Input ---------------------------------------------------------------

  private bind() {
    const c = this.canvas;
    const on = <K extends keyof HTMLElementEventMap>(
      el: HTMLElement | Document | Window,
      type: K | string,
      fn: (e: never) => void,
      options?: AddEventListenerOptions,
    ) => {
      el.addEventListener(type, fn as EventListener, options);
      this.observers.push(() => el.removeEventListener(type, fn as EventListener, options));
    };

    on(c, 'pointerdown', (e: PointerEvent) => {
      this.sounds.unlock();
      this.point(e);
      const hit = this.pick(e);
      this.pressed = hit;
      this.pressAt = { x: e.clientX, y: e.clientY };
      if (hit?.kind === 'toy') {
        c.setPointerCapture(e.pointerId);
        this.world.grab(hit.toy);
        this.moveHeld();
        this.clearHints('toy');
        this.firstPlay();
        c.style.cursor = 'grabbing';
      } else if (hit?.kind === 'dog') {
        // A quick click is a pat. Dragging, or holding on for a moment, picks the dog up.
        c.setPointerCapture(e.pointerId);
        const dog = hit.dog;
        window.clearTimeout(this.liftTimer);
        this.liftTimer = window.setTimeout(() => this.liftPressed(dog), 260);
      } else if (!hit) {
        this.opts.onElsewhere?.(e.clientX, e.clientY, true);
      }
    });

    on(c, 'pointermove', (e: PointerEvent) => {
      this.point(e);
      this.world.pointer.active = true;
      if (e.pointerType === 'mouse' && !this.reducedMotion) this.swayGoal.copy(this.ndc);
      if (this.pressed?.kind === 'dog' && !this.world.pointer.heldDog) {
        if (Math.hypot(e.clientX - this.pressAt.x, e.clientY - this.pressAt.y) > 8) this.liftPressed(this.pressed.dog);
      }
      if (this.world.pointer.held || this.world.pointer.heldDog) {
        this.moveHeld();
        return;
      }
      const hit = this.pick(e);
      this.hovered = hit?.kind === 'dog' ? hit.dog : null;
      c.style.cursor = hit ? (hit.kind === 'toy' || hit.kind === 'dog' ? 'grab' : 'pointer') : '';
      if (!hit && e.pointerType === 'mouse') this.opts.onElsewhere?.(e.clientX, e.clientY, false);
    });

    const up = (e: PointerEvent) => {
      const pressed = this.pressed;
      this.pressed = null;
      const moved = Math.hypot(e.clientX - this.pressAt.x, e.clientY - this.pressAt.y);
      window.clearTimeout(this.liftTimer);
      if (this.world.pointer.heldDog) {
        this.world.setDown();
        c.style.cursor = '';
        return;
      }
      if (this.world.pointer.held) {
        // A tap without a drag just gives the toy a squeeze.
        if (moved < 8) this.sounds.play('squeak', 1.1, 0.8);
        this.world.letGo();
        c.style.cursor = '';
        return;
      }
      if (!pressed || moved > 12) return;
      if (pressed.kind === 'bell') this.ringBell();
      else if (pressed.kind === 'tree') this.spotSquirrel();
      else if (pressed.kind === 'hydrant') this.spray();
      else if (pressed.kind === 'dog') {
        this.world.pet(pressed.dog);
        this.firstPlay();
      }
    };
    on(c, 'pointerup', up);
    on(c, 'pointercancel', () => {
      this.pressed = null;
      window.clearTimeout(this.liftTimer);
      if (this.world.pointer.held) this.world.letGo();
      this.world.setDown();
    });
    on(c, 'pointerleave', () => {
      this.world.pointer.active = false;
      this.hovered = null;
      this.swayGoal.set(0, 0);
    });

    // Let the page scroll under a finger unless that finger landed on something to play with.
    on(c, 'touchstart', (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch && this.pick(touch)) e.preventDefault();
    }, { passive: false });

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.host);
    this.observers.push(() => ro.disconnect());

    // Don't burn battery when the yard is scrolled away or the tab is hidden.
    const io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.sync();
    }, { threshold: 0.02 });
    io.observe(this.host);
    this.observers.push(() => io.disconnect());
    on(document, 'visibilitychange', () => this.sync());
  }

  private sync() {
    if (this.visible && document.visibilityState === 'visible') this.start();
    else this.stop();
  }

  private firstPlay() {
    if (this.played) return;
    this.played = true;
    this.opts.onFirstPlay?.();
  }

  private point(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.plane.constant = 0;
    if (this.raycaster.ray.intersectPlane(this.plane, this.v)) this.world.pointer.ground.copy(this.v);
  }

  /** The press on this dog has turned into a carry. */
  private liftPressed(dog: Dog) {
    window.clearTimeout(this.liftTimer);
    if (this.pressed?.kind !== 'dog' || this.pressed.dog !== dog || this.world.pointer.heldDog) return;
    this.world.lift(dog);
    this.moveHeld();
    this.firstPlay();
    this.canvas.style.cursor = 'grabbing';
  }

  private moveHeld() {
    this.plane.constant = -HOLD_Y;
    if (this.raycaster.ray.intersectPlane(this.plane, this.v)) this.world.moveHeld(this.v.x, HOLD_Y, this.v.z);
  }

  private screen(world: THREE.Vector3, out = { x: 0, y: 0 }) {
    this.v.copy(world).project(this.camera);
    out.x = (this.v.x * 0.5 + 0.5) * this.width;
    out.y = (-this.v.y * 0.5 + 0.5) * this.height;
    return out;
  }

  /** What is under this point? Generous hit areas, so it works with a thumb. */
  private pick(e: { clientX: number; clientY: number }): Pick {
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const unit = this.width / (YARD.maxX - YARD.minX + 18);
    const s = { x: 0, y: 0 };
    const near = (p: THREE.Vector3) => {
      this.screen(p, s);
      return Math.hypot(s.x - x, s.y - y);
    };

    // Score everything by how far the pointer is from it, relative to its own reach.
    // Toys win ties, since they are small and the dogs tend to stand on them.
    let best: Pick = null;
    let bestScore = 1;
    const toyReach = Math.max(24, unit * 3.6);
    for (const toy of this.world.toys) {
      if (toy.state === 'buried') continue;
      const score = (near(toy.pos) / toyReach) * 0.8;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'toy', toy };
      }
    }
    const bellScore = near(BELL) / Math.max(22, unit * 3);
    if (bellScore < bestScore) {
      bestScore = bellScore;
      best = { kind: 'bell' };
    }
    const p = new THREE.Vector3();
    const hydrantScore = near(p.set(PARK.hydrant.x, 4, PARK.hydrant.z)) / Math.max(22, unit * 3.4);
    if (hydrantScore < bestScore) {
      bestScore = hydrantScore;
      best = { kind: 'hydrant' };
    }
    // The whole crown of the tree counts, but anything standing in front of it wins.
    const treeScore = (near(p.copy(PARK.squirrel).setY(22)) / Math.max(40, unit * 9)) * 1.3;
    if (treeScore < bestScore) {
      bestScore = treeScore;
      best = { kind: 'tree' };
    }
    const dogReach = Math.max(30, unit * 5);
    for (const dog of this.world.dogs) {
      p.set(dog.pos.x, 4, dog.pos.y);
      const score = Math.min(near(p), near(dog.rig.crown.getWorldPosition(p)) + unit * 2) / dogReach;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'dog', dog };
      }
    }
    return best;
  }

  // ---- Overlay: bubbles, name tags, hints -----------------------------------

  private bubble(dog: Dog, text: string, kind: BubbleKind) {
    if (kind === 'bark' || kind === 'alert') {
      // One thing at a time per dog.
      this.bubbles = this.bubbles.filter((b) => {
        if (b.dog === dog && (b.kind === 'bark' || b.kind === 'alert')) {
          b.el.remove();
          return false;
        }
        return true;
      });
    }
    const el = document.createElement('span');
    el.className = `yard-bubble is-${kind}`;
    el.textContent = text;
    el.style.setProperty('--accent', dog.profile.accent);
    // The pin follows the dog; the bubble inside it is free to animate without fighting that.
    const pin = document.createElement('span');
    pin.append(el);
    const entry: Bubble = { el: pin, dog, kind, dx: (Math.random() - 0.5) * 26 };
    el.addEventListener('animationend', () => {
      pin.remove();
      this.bubbles = this.bubbles.filter((b) => b !== entry);
    });
    this.overlay.append(pin);
    this.bubbles.push(entry);
  }

  private addHint(kind: HintKind, at: () => THREE.Vector3, label: string) {
    const el = document.createElement('span');
    const ring = document.createElement('span');
    ring.className = `yard-hint is-${kind}`;
    el.append(ring);
    if (label) {
      const text = document.createElement('span');
      text.className = 'yard-hint-label';
      text.textContent = label;
      el.append(text);
    }
    this.overlay.append(el);
    this.hints.push({ el, at, kind });
  }

  private clearHints(kind: HintKind) {
    this.hints = this.hints.filter((h) => {
      if (h.kind !== kind) return true;
      h.el.remove();
      return false;
    });
  }

  // ---- Frame ---------------------------------------------------------------

  private frame(dt: number) {
    this.world.update(dt);
    this.sounds.ambience(dt, this.busy);

    // Lean the camera a touch toward the mouse, so the meadow has some depth to it.
    this.sway.lerp(this.swayGoal, 1 - Math.exp(-2.5 * dt));

    this.particles.update(dt);
    const time = this.world.time;
    this.flies.forEach((fly, i) => {
      const at = this.world.flies[i];
      fly.rotation.y = Math.atan2(at.x - fly.position.x, at.z - fly.position.z);
      fly.position.copy(at);
      const flap = Math.sin(time * 22 + i * 2) * 0.9;
      fly.children[0].rotation.y = flap;
      fly.children[1].rotation.y = -flap;
    });
    const squirrel = this.yard.squirrel;
    squirrel.visible = this.world.rally?.kind === 'squirrel';
    if (squirrel.visible) squirrel.rotation.z = Math.sin(time * 16) * 0.12;

    this.bellPulse = Math.max(0, this.bellPulse - dt * 1.4);
    const glow = 1 + this.bellPulse * 0.9 + (this.world.commotion > 0 ? 0 : 0.12 * Math.sin(this.world.time * 3));
    this.yard.bell.scale.setScalar(glow);

    this.draw();
  }

  /** Put the picture on the screen as things stand, without moving anything on. */
  private draw() {
    this.camera.position.set(this.camHome.x + this.sway.x * 5, this.camHome.y + this.sway.y * 2, this.camHome.z);
    this.camera.lookAt(this.camTarget);
    this.camera.updateMatrixWorld();
    this.renderer.render(this.scene, this.camera);

    const s = { x: 0, y: 0 };
    const p = new THREE.Vector3();
    for (const b of this.bubbles) {
      this.screen(b.dog.rig.crown.getWorldPosition(p), s);
      b.el.style.transform = `translate(${s.x + b.dx}px, ${s.y}px)`;
    }
    for (const [dog, tag] of this.tags) {
      this.screen(p.set(dog.pos.x, 0, dog.pos.y + 2), s);
      tag.style.transform = `translate(${s.x}px, ${s.y}px)`;
      tag.classList.toggle('is-on', this.hovered === dog || dog.state === 'pet');
    }
    for (const h of this.hints) {
      this.screen(h.at(), s);
      h.el.style.transform = `translate(${s.x}px, ${s.y}px)`;
    }
  }
}

export type { DogId };
