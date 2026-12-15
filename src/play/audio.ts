import { sfx } from '../lib/sfx';
import type { SoundName } from './sim';

/**
 * The park's own noises. They are synthesised through the site's one audio context
 * (lib/sfx.ts), so the sound switch in the navigation silences the park too.
 */
/** The dogs with a recording of a real bark in public/sounds. Worked out at build time. */
const RECORDED = (process.env.NEXT_PUBLIC_BARKS ?? '').split(',').filter(Boolean);

export class Sounds {
  /** The bark files as downloaded, and then as decoded once sound is allowed. */
  private files = new Map<string, Promise<ArrayBuffer | null>>();
  private barks = new Map<string, AudioBuffer>();
  private decoding = false;
  /** Seconds until the next bird has something to say. */
  private nextBird = 2.5;

  constructor() {
    // Fetch the barks straight away (they are a few kilobytes each), so they are ready
    // to decode the moment the first press allows sound.
    for (const id of RECORDED) {
      this.files.set(
        id,
        fetch(`/sounds/${id}.mp3`)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null),
      );
    }
    // Sound may have been woken by a press elsewhere on the site, long before the park is touched.
    sfx.whenUnlocked(() => this.decode());
  }

  /** Browsers only allow sound after a click or tap; call this from one. */
  unlock() {
    sfx.unlock();
  }

  /** Turn the downloaded files into something playable. Needs sound to be allowed first. */
  private decode() {
    if (this.decoding || !sfx.ctx) return;
    this.decoding = true;
    for (const [id, file] of this.files) {
      void file
        .then((data) => (data ? sfx.ctx!.decodeAudioData(data) : null))
        .then((buffer) => buffer && this.barks.set(id, buffer))
        .catch(() => {
          /* that dog stays quiet */
        });
    }
  }

  play(name: SoundName, pitch = 1, volume = 1, who?: string) {
    const t = sfx.now();
    if (t === null) return;
    const ctx = sfx.ctx!;
    switch (name) {
      case 'bark': {
        const recording = who ? this.barks.get(who) : undefined;
        if (recording) {
          // A real bark, never quite the same twice.
          const src = ctx.createBufferSource();
          src.buffer = recording;
          src.playbackRate.value = 0.94 + Math.random() * 0.12;
          const amp = ctx.createGain();
          amp.gain.value = Math.min(1.3, volume * 1.15);
          src.connect(amp);
          amp.connect(sfx.master!);
          src.start(t);
        } else if (!who || !RECORDED.includes(who)) {
          // Only a dog with no recording at all gets the synthesised stand-in. One whose
          // recording is still on its way says nothing rather than something fake.
          sfx.bark(pitch, volume, t);
        }
        break;
      }
      case 'bell':
        sfx.tone('sine', [[0, 659]], 0.9, 0.3, t);
        sfx.tone('triangle', [[0, 1318]], 0.5, 0.06, t);
        sfx.tone('sine', [[0, 523]], 1.3, 0.3, t + 0.42);
        sfx.tone('triangle', [[0, 1046]], 0.7, 0.06, t + 0.42);
        break;
      case 'squeak':
        sfx.tone('sine', [[0, 850 * pitch], [0.07, 1500 * pitch], [0.16, 950 * pitch]], 0.18, 0.13 * volume, t);
        break;
      case 'bounce':
        sfx.tone('sine', [[0, 210 * pitch], [0.09, 90 * pitch]], 0.12, 0.3 * volume, t);
        break;
      case 'growl':
        sfx.tone('sawtooth', [[0, 78 * pitch], [0.2, 96 * pitch], [0.4, 70 * pitch]], 0.42, 0.1 * volume, t, 420);
        break;
      case 'splash':
        sfx.hiss(0.28, 0.35 * volume, t, 900 * pitch);
        sfx.hiss(0.16, 0.2 * volume, t + 0.03, 2600 * pitch);
        break;
      case 'chitter':
        // A squirrel being rude.
        for (let i = 0; i < 7; i++) {
          sfx.tone('square', [[0, 2300 + (i % 2) * 500], [0.03, 1700]], 0.04, 0.05, t + i * 0.075 + (i > 3 ? 0.12 : 0), 5000);
        }
        break;
      case 'spray':
        for (let i = 0; i < 6; i++) sfx.hiss(0.4, 0.16, t + i * 0.3, 3200);
        break;
      case 'pop':
        sfx.tone('sine', [[0, 420], [0.06, 760]], 0.08, 0.12 * volume, t);
        break;
    }
  }

  /**
   * Birdsong, so the park is never quite silent. Call once a frame; every few seconds a
   * bird somewhere off to one side sings a short phrase. `hush` is for when the dogs are
   * making enough noise on their own.
   */
  ambience(dt: number, hush: boolean) {
    this.nextBird -= dt;
    if (this.nextBird > 0) return;
    this.nextBird = 2.2 + Math.random() * 5.5;
    const t = sfx.now();
    if (t === null || hush) return;

    const pan = Math.random() * 1.6 - 0.8;
    const base = 2400 + Math.random() * 1700;
    const quiet = 0.018 + Math.random() * 0.02;
    if (Math.random() < 0.5) {
      // A run of quick chirps, each one a little slide upwards.
      const count = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        const f = base * (1 + (i % 2) * 0.12);
        sfx.tone('sine', [[0, f], [0.05, f * 1.35]], 0.07, quiet, t + i * 0.11, undefined, pan);
      }
    } else {
      // Two notes and a trill: "twee-too, tititit".
      sfx.tone('sine', [[0, base * 1.2], [0.14, base]], 0.16, quiet, t, undefined, pan);
      sfx.tone('sine', [[0, base * 0.9], [0.12, base * 0.82]], 0.16, quiet, t + 0.2, undefined, pan);
      for (let i = 0; i < 4; i++) sfx.tone('sine', [[0, base * 1.4], [0.03, base * 1.6]], 0.04, quiet * 0.8, t + 0.46 + i * 0.06, undefined, pan);
    }
  }
}
