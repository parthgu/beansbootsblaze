/**
 * The sound engine for the home page's park and title, the only parts of the site that
 * make any noise.
 *
 * This is the small half that the page itself needs: the one AudioContext, the sound
 * switch (the button on the lawn reads and sets it), the notes the title plays, and the
 * building blocks the park's sounds are synthesised from. The sounds themselves are in play/audio.ts, which only
 * loads along with the park.
 */

const MUTE_KEY = 'bbb:muted';

/** The title is a toy xylophone: one bar per letter, low at the ends and high in the middle. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

class Sfx {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  noise: AudioBuffer | null = null;
  shaper: Float32Array<ArrayBuffer> | null = null;

  private off = false;
  private read = false;
  private listeners = new Set<() => void>();
  private armed = false;
  private unlockedAt = 0;
  private waiting: (() => void)[] = [];

  // ---- The switch ------------------------------------------------------------

  get muted(): boolean {
    if (!this.read && typeof window !== 'undefined') {
      this.read = true;
      try {
        this.off = localStorage.getItem(MUTE_KEY) === '1';
      } catch {
        /* private mode */
      }
    }
    return this.off;
  }

  set muted(value: boolean) {
    this.read = true;
    this.off = value;
    try {
      localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      /* private mode */
    }
    for (const tell of this.listeners) tell();
  }

  subscribe = (tell: () => void) => {
    this.listeners.add(tell);
    return () => {
      this.listeners.delete(tell);
    };
  };

  /**
   * Browsers refuse to make a sound until the visitor has clicked, tapped or pressed a key
   * somewhere on the page; moving the mouse does not count. This listens for the first
   * such press anywhere on the site and wakes the sound up with it, so that by the time
   * anyone reaches for the title or the park, they are usually already allowed to be heard.
   */
  arm() {
    if (this.armed || typeof window === 'undefined') return;
    this.armed = true;
    const wake = () => this.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) {
      window.addEventListener(type, wake, { capture: true, passive: true });
    }
  }

  /** Run this once sound is allowed: now if it already is, otherwise at the first press. */
  whenUnlocked(run: () => void) {
    if (this.ctx) run();
    else this.waiting.push(run);
  }

  /** Browsers only allow sound after a click or tap; call this from one. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.unlockedAt = performance.now();
        void this.ctx.resume();
      }
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.unlockedAt = performance.now();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.4;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.shaper = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) this.shaper[i] = Math.tanh(((i / 1023) * 2 - 1) * 3.2);
    for (const run of this.waiting.splice(0)) run();
  }

  /** The current time on the audio clock, or null if nothing should be heard right now. */
  now(): number | null {
    if (!this.ctx || !this.master || this.muted) return null;
    // A context takes a moment to start after the press that woke it. Whatever that same
    // press wanted to play should still be heard, so the first half second is let through.
    if (this.ctx.state !== 'running' && performance.now() - this.unlockedAt > 500) return null;
    return this.ctx.currentTime;
  }

  // ---- The title ---------------------------------------------------------------

  /** One bar of the xylophone. `at` runs 0..1 along the title. */
  note(at: number) {
    const t = this.now();
    if (t === null) return;
    // Up to the middle of the arch and back down again, like the letters themselves.
    const climb = 1 - Math.abs(at * 2 - 1);
    const step = SCALE[Math.round(climb * (SCALE.length - 1))];
    const f = 392 * 2 ** (step / 12);
    this.tone('sine', [[0, f]], 0.5, 0.22, t);
    this.tone('sine', [[0, f * 4]], 0.14, 0.05, t);
    this.tone('triangle', [[0, f * 2]], 0.2, 0.03, t);
  }

  // ---- Building blocks for the park's sounds -------------------------------

  /**
   * The stand-in bark, for a dog with no recording in public/sounds.
   * A bark is a rough, buzzy voice pushed through a mouth that snaps open and shut:
   * the pitch jumps up and falls away, and the mouth's resonances sweep down as it closes.
   * `f0` is the voice: about 200 Hz for a big dog, 600 Hz for a small one.
   */
  bark(f0: number, volume = 1, when?: number) {
    const t = when ?? this.now();
    if (t === null || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const big = Math.max(0, Math.min(1, (680 - f0) / 460));
    const f = f0 * (0.93 + Math.random() * 0.14);
    const dur = 0.1 + 0.1 * big;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.9 * volume, t + 0.01);
    out.gain.setValueAtTime(0.9 * volume, t + dur * 0.4);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.master);

    // The voice: a saw with a rougher note an octave below it, overdriven until it rasps.
    const drive = ctx.createWaveShaper();
    drive.curve = this.shaper;
    const voice = ctx.createGain();
    voice.gain.value = 0.9;
    voice.connect(drive);
    for (const [type, mult, level] of [['sawtooth', 1, 1], ['square', 0.5, 0.55], ['sawtooth', 1.51, 0.25]] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f * mult * 0.8, t);
      osc.frequency.exponentialRampToValueAtTime(f * mult * 1.3, t + 0.022);
      osc.frequency.exponentialRampToValueAtTime(f * mult * 0.62, t + dur);
      const amp = ctx.createGain();
      amp.gain.value = level;
      osc.connect(amp);
      amp.connect(voice);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    // The mouth: two resonances that fall as the jaw closes. Smaller dogs sit higher.
    const formants: [number, number, number][] = [
      [520 + 520 * (1 - big), 5, 1],
      [1250 + 1100 * (1 - big), 7, 0.55],
    ];
    for (const [freq, q, level] of formants) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = q;
      band.frequency.setValueAtTime(freq * 1.25, t);
      band.frequency.exponentialRampToValueAtTime(freq * 0.72, t + dur);
      const amp = ctx.createGain();
      amp.gain.value = level;
      drive.connect(band);
      band.connect(amp);
      amp.connect(out);
    }

    // The breath: a burst of air at the front of the bark.
    const air = ctx.createBufferSource();
    air.buffer = this.noise;
    const airBand = ctx.createBiquadFilter();
    airBand.type = 'bandpass';
    airBand.Q.value = 1.2;
    airBand.frequency.value = 1500 + 1400 * (1 - big);
    const airAmp = ctx.createGain();
    airAmp.gain.setValueAtTime(0.5, t);
    airAmp.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.8);
    air.connect(airBand);
    airBand.connect(airAmp);
    airAmp.connect(out);
    air.start(t);
    air.stop(t + dur + 0.02);
  }

  tone(type: OscillatorType, freq: [number, number][], dur: number, gain: number, t: number, lowpass?: number, pan = 0) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq[0][1], t);
    for (let i = 1; i < freq.length; i++) osc.frequency.exponentialRampToValueAtTime(freq[i][1], t + freq[i][0]);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      node.connect(filter);
      node = filter;
    }
    node.connect(amp);
    let out: AudioNode = amp;
    if (pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      amp.connect(panner);
      out = panner;
    }
    out.connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  hiss(dur: number, gain: number, t: number, band: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = band;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

/** The one engine. Safe to import anywhere: nothing happens until `unlock()`. */
export const sfx = new Sfx();
