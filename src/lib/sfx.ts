/**
 * Every sound on the site, made on the spot: there are no audio files to download.
 *
 * This is the small shared half. It owns the one AudioContext, the mute switch and the
 * handful of noises the pages themselves make (a press, a photo opening, a letter of the
 * title being played like a xylophone, a bark). The park adds its own on top, in
 * play/audio.ts, through the same context and the same switch.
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

  /** Browsers only allow sound after a click or tap; call this from one. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.4;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.shaper = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) this.shaper[i] = Math.tanh(((i / 1023) * 2 - 1) * 3.2);
  }

  /** The current time on the audio clock, or null if nothing should be heard right now. */
  now(): number | null {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== 'running') return null;
    return this.ctx.currentTime;
  }

  // ---- What the pages play ---------------------------------------------------

  /** A soft bubble pop, for buttons. Higher `pitch` for smaller things. */
  pop(pitch = 1, volume = 1) {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', [[0, 360 * pitch], [0.07, 720 * pitch]], 0.09, 0.16 * volume, t);
  }

  /** The same pop backwards, for switching something off or closing it. */
  unpop(pitch = 1) {
    const t = this.now();
    if (t === null) return;
    this.tone('sine', [[0, 640 * pitch], [0.08, 300 * pitch]], 0.1, 0.14, t);
  }

  /** A tiny wooden tick: stepping to the next photo. */
  tick(pitch = 1) {
    const t = this.now();
    if (t === null) return;
    this.tone('triangle', [[0, 1500 * pitch], [0.02, 900 * pitch]], 0.045, 0.1, t);
  }

  /** A photo coming off the line: a quick flutter of paper, then it lands. */
  flip() {
    const t = this.now();
    if (t === null) return;
    this.hiss(0.09, 0.1, t, 3800);
    this.tone('sine', [[0, 300], [0.09, 520]], 0.12, 0.14, t + 0.05);
  }

  /** A clothes peg letting go and snapping back. */
  peg() {
    const t = this.now();
    if (t === null) return;
    this.tone('square', [[0, 1900], [0.012, 1200]], 0.03, 0.035, t, 4200);
    this.tone('triangle', [[0, 620], [0.03, 480]], 0.07, 0.09, t + 0.012);
  }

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

  /** A little rising run, for good news: a photo fetched, a page arrived at. */
  ta(da = 3) {
    const t = this.now();
    if (t === null) return;
    for (let i = 0; i < da; i++) {
      const f = 523 * 2 ** ([0, 4, 7, 12][i] / 12);
      this.tone('sine', [[0, f]], 0.3, 0.14, t + i * 0.07);
      this.tone('sine', [[0, f * 3]], 0.1, 0.025, t + i * 0.07);
    }
  }

  /**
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

  /** Two barks, the way a dog says hello. */
  woof(f0: number, volume = 0.7) {
    const t = this.now();
    if (t === null) return;
    this.bark(f0, volume, t);
    this.bark(f0 * 1.04, volume * 0.85, t + 0.19 + (680 - f0) / 4600);
  }

  // ---- Building blocks, shared with the park ---------------------------------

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

/** One for the whole site. Safe to import anywhere: nothing happens until `unlock()`. */
export const sfx = new Sfx();
