import * as THREE from 'three';
import { DOG_BY_ID, type DogId } from '../data/dogs';
import { Sounds } from './audio';
import type { DogRig, Pose } from './dogRig';
import { PORTRAIT_H, PORTRAIT_LOOKS, PORTRAIT_W, facing, portraitPose, portraitScene } from './portrait';
import { makeRenderer } from './stage';

/** Everything you can ask a dog to do on its own page. */
export type Trick = 'sit' | 'down' | 'up' | 'bow' | 'spin' | 'shake' | 'nap' | 'speak';
/** The tricks a dog stays in until it is told otherwise. Asking again lets it up. */
export type Hold = 'sit' | 'down' | 'nap';

const HOLDS = new Set<string>(['sit', 'down', 'nap']);
/** How long the dog keeps the pose of its picture before it comes to life, in seconds. */
const STILL = 0.7;
/** How long each of the other tricks lasts, in seconds. */
const LASTS: Partial<Record<Trick, number>> = { up: 1.7, bow: 1.6, spin: 0.95, shake: 0.9 };

/** How much taller than its picture the live view is, so a dog up on its hind legs has headroom. */
const HEADROOM = 0.4;

const MUTE_KEY = 'bbb:muted';
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The dog at the top of its own page, alive: the picture that was there is one frame of
 * this very scene (see portrait.ts), so the live dog takes over from it without a jump.
 *
 * It watches the pointer, wags when it is petted, and does tricks when asked. How it does
 * them comes from its `mind`: a barkier dog has more to say when told to speak.
 */
export class DogStage {
  private readonly sounds = new Sounds();
  private readonly profile;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rig: DogRig;
  private readonly canvas = document.createElement('canvas');
  private readonly overlay = document.createElement('div');
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly point = new THREE.Vector3();
  private readonly cleanup: (() => void)[] = [];

  private frame = 0;
  private before = 0;
  private visible = true;
  private time = 0;

  /** What the dog is holding (sit, down, nap), and the one-off trick on top of it, if any. */
  private hold: Hold | null = null;
  private act: Trick | null = null;
  private actEnds = 0;
  /** The pose all of that adds up to, before the head turns to watch the pointer. */
  private base: Pose;
  private readonly home: number;

  /** Where the pointer is, -1..1 across and down the stage, and whether it has been seen at all. */
  private look = { x: 0, y: 0, known: false };
  /** 0..1, how pleased it is right now. Petting and tricks raise it; it settles on its own. */
  private joy = 0;
  private squint = 0;
  private airV = 0;
  private barksLeft = 0;
  private nextBark = 0;
  private yap = 0;
  private nextZ = 0;

  constructor(
    private readonly host: HTMLElement,
    id: DogId,
    private readonly onHold: (hold: Hold | null) => void,
  ) {
    this.profile = DOG_BY_ID[id];
    const { pose, cushion } = PORTRAIT_LOOKS.page[id];
    const { scene, camera, rig } = portraitScene(id, pose, cushion);
    this.scene = scene;
    this.camera = camera;
    this.rig = rig;
    this.home = facing(pose);
    this.base = { ...rig.target };

    this.canvas.className = 'stage-canvas';
    // The picture underneath keeps its description; this is the same dog, moving.
    this.canvas.setAttribute('aria-hidden', 'true');
    this.overlay.className = 'stage-overlay';
    // Throws where there is no WebGL; whoever made us keeps the picture instead.
    this.renderer = makeRenderer(this.canvas);
    host.append(this.canvas, this.overlay);

    try {
      this.sounds.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      /* private mode */
    }

    this.resize();
    const sizes = new ResizeObserver(() => this.resize());
    sizes.observe(host);
    // Only draw while it is on screen and the tab is in front.
    const seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    });
    seen.observe(host);
    const tab = () => this.wake();
    document.addEventListener('visibilitychange', tab);

    const move = (e: PointerEvent) => {
      const box = host.getBoundingClientRect();
      this.look.x = clamp((e.clientX - (box.left + box.width / 2)) / (window.innerWidth / 2), -1, 1);
      this.look.y = clamp((e.clientY - (box.top + box.height * 0.45)) / (window.innerHeight / 2), -1, 1);
      this.look.known = true;
      this.canvas.style.cursor = this.hit(e) ? 'pointer' : '';
    };
    const press = (e: PointerEvent) => {
      this.sounds.unlock();
      if (this.hit(e)) this.pet();
    };
    window.addEventListener('pointermove', move, { passive: true });
    this.canvas.addEventListener('pointerdown', press);

    this.cleanup.push(
      () => sizes.disconnect(),
      () => seen.disconnect(),
      () => document.removeEventListener('visibilitychange', tab),
      () => window.removeEventListener('pointermove', move),
      () => this.canvas.removeEventListener('pointerdown', press),
    );

    // Draw the first frame now, in the pose of the picture, so the swap cannot be seen…
    this.renderer.render(this.scene, this.camera);
    // …then, a moment later (see update), get up and look pleased to see you.
    this.joy = 0.7;
    this.before = performance.now();
    this.wake();
  }

  /** Ask for a trick. The held ones (sit, down, nap) toggle: ask again and the dog gets up. */
  do(trick: Trick) {
    this.sounds.unlock();
    if (HOLDS.has(trick)) {
      this.hold = this.hold === trick ? null : (trick as Hold);
      this.act = null;
      this.barksLeft = 0;
      this.onHold(this.hold);
    } else if (trick === 'speak') {
      // You cannot bark lying down asleep.
      if (this.hold === 'nap') this.release();
      this.barksLeft = 1 + Math.round(this.profile.mind.barky * 3);
      this.nextBark = this.time;
    } else {
      // Shaking works sitting or lying; everything else needs the dog on its feet.
      if (trick !== 'shake' || this.hold === 'nap') this.release();
      this.act = trick;
      this.actEnds = this.time + (LASTS[trick] ?? 1);
      this.joy = Math.max(this.joy, 0.7);
    }
    this.settle();
  }

  /** A hand on the dog. */
  pet() {
    this.say('♥', 'love');
    this.squint = 0.5;
    if (this.hold === 'nap') {
      // Not enough to wake it. The tail knows, though.
      this.joy = Math.max(this.joy, 0.35);
      return;
    }
    this.joy = 1;
    if (this.rig.air <= 0.01) this.airV = 7;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    for (const off of this.cleanup) off();
    this.sounds.dispose();
    this.renderer.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.canvas.remove();
    this.overlay.remove();
  }

  // ---- Poses ---------------------------------------------------------------

  private release() {
    if (!this.hold) return;
    this.hold = null;
    this.onHold(null);
  }

  /** Work out the pose for whatever is being held and whatever is being done on top of it. */
  private settle() {
    const rig = this.rig;
    const held = this.hold === 'sit' ? rig.sit() : this.hold === 'down' ? rig.lie() : this.hold === 'nap' ? rig.sleep() : rig.stand();
    let pose: Pose = { ...held, ear: this.hold === 'nap' ? 0 : 0.25 };
    if (this.act === 'up') pose = { ...rig.rear(), tongue: 1 };
    if (this.act === 'bow') pose = portraitPose(rig, 'bow');
    this.base = pose;
    rig.shake = this.act === 'shake' ? 1 : 0;
    rig.gaitAmp = this.act === 'spin' ? 1 : 0;
  }

  private bark() {
    const mind = this.profile.mind;
    this.say(pick(this.profile.barks), 'bark');
    this.sounds.play('bark', mind.voice, 0.8, this.profile.id);
    if (this.rig.air <= 0.01) this.airV = 9;
    this.yap = 0.16;
    this.joy = Math.min(1, this.joy + 0.25);
    this.barksLeft--;
    // A dog with a lot to say says it faster.
    this.nextBark = this.time + 0.3 + (1 - mind.barky) * 0.3;
  }

  // ---- Per-frame -----------------------------------------------------------

  private wake() {
    cancelAnimationFrame(this.frame);
    if (!this.visible || document.hidden) return;
    this.before = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.before) / 1000);
    this.before = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.tick);
  };

  private update(dt: number) {
    const rig = this.rig;
    const asleep = this.hold === 'nap';
    const before = this.time;
    this.time += dt;

    // The first thing it does is get up out of the pose it was pictured in.
    if (before < STILL && this.time >= STILL && !this.act && !this.hold) this.settle();
    if (this.act && this.time >= this.actEnds) {
      this.act = null;
      this.settle();
    }

    // Spinning: once round on the spot, trotting, easing in and out.
    let yaw = this.home;
    if (this.act === 'spin') {
      const p = clamp(1 - (this.actEnds - this.time) / LASTS.spin!, 0, 1);
      yaw += (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)) * Math.PI * 2;
      rig.gaitPhase += dt * 16;
    }
    rig.root.rotation.y = yaw;

    if (this.barksLeft > 0 && this.time >= this.nextBark) this.bark();
    this.yap = Math.max(0, this.yap - dt);
    this.squint = Math.max(0, this.squint - dt);

    // Hops.
    if (this.airV !== 0 || rig.air > 0) {
      rig.air += this.airV * dt;
      this.airV -= 120 * dt;
      if (rig.air <= 0) {
        rig.air = 0;
        this.airV = 0;
      }
    }

    this.joy = Math.max(0, this.joy - dt * 0.35);
    rig.wag = asleep ? this.joy * 0.5 : 0.25 + 0.75 * this.joy;
    rig.wagHz = 2.5 + 4 * this.joy;
    rig.pant = asleep ? 0 : Math.max(0, this.joy - 0.35);

    // Asleep: a "z" now and then.
    if (asleep && this.time >= this.nextZ) {
      this.say('z', 'sleep');
      this.nextZ = this.time + 2.2;
    }

    // Awake and not mid-trick, the head follows the pointer, with a tilt when it is far to
    // one side. With no pointer to watch (a phone), it looks about on its own instead.
    const pose: Partial<Pose> = { ...this.base };
    if (!asleep && this.act !== 'spin' && this.act !== 'shake' && this.time > STILL) {
      const x = this.look.known ? this.look.x : Math.sin(this.time * 0.7) * 0.45;
      const y = this.look.known ? this.look.y : Math.sin(this.time * 0.43) * 0.2;
      pose.headYaw = this.base.headYaw + x * 0.55;
      pose.headPitch = this.base.headPitch - y * 0.28;
      pose.headTilt = this.base.headTilt + x * 0.14;
    }
    if (this.yap > 0) {
      pose.headPitch = (pose.headPitch ?? 0) + 0.4;
      pose.ear = 0.9;
    }
    if (this.squint > 0 && !asleep) {
      pose.eyes = 0.3;
      pose.tongue = 1;
    }
    rig.setPose(pose);
    rig.update(dt);
  }

  // ---- Layout, pointer, bubbles --------------------------------------------

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = (w * PORTRAIT_H) / PORTRAIT_W;
    this.renderer.setSize(w, Math.round(h * (1 + HEADROOM)), false);
    // The picture's own framing, plus extra sky above it.
    this.camera.setViewOffset(PORTRAIT_W, PORTRAIT_H, 0, -PORTRAIT_H * HEADROOM, PORTRAIT_W, PORTRAIT_H * (1 + HEADROOM));
    this.renderer.render(this.scene, this.camera);
  }

  /** Is this pointer on the dog itself? */
  private hit(e: PointerEvent): boolean {
    const box = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.intersectObject(this.rig.root, true).length > 0;
  }

  /** A word (or a heart, or a z) that pops up over the dog's head and floats away. */
  private say(text: string, kind: 'bark' | 'love' | 'sleep') {
    if (kind === 'bark') for (const old of this.overlay.querySelectorAll('.is-bark')) old.remove();
    this.rig.crown.getWorldPosition(this.point).project(this.camera);
    const el = document.createElement('span');
    el.className = `stage-bubble is-${kind}`;
    el.textContent = text;
    el.style.left = `${((this.point.x + 1) / 2) * 100 + (kind === 'bark' ? 0 : (Math.random() - 0.5) * 8)}%`;
    el.style.top = `${((1 - this.point.y) / 2) * 100}%`;
    el.addEventListener('animationend', () => el.remove());
    this.overlay.append(el);
  }
}
