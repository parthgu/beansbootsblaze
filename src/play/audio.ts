import type { SoundName } from './sim';

/** Tiny synthesised sound effects, so there are no audio files to load. */
export class Sounds {
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private shaper: Float32Array<ArrayBuffer> | null = null;
  /** Real recordings, by dog id, if any were found in public/sounds/. */
  private recorded = new Map<string, AudioBuffer>();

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
    void this.loadRecordings();
  }

  /**
   * If public/sounds/beans.mp3 (or boots, blaze) exists, that dog barks with its own voice.
   * Anything missing falls back to the synthesised bark.
   */
  private async loadRecordings() {
    for (const id of (process.env.NEXT_PUBLIC_BARKS ?? '').split(',').filter(Boolean)) {
      try {
        const res = await fetch(`/sounds/${id}.mp3`);
        if (!res.ok) continue;
        const buffer = await this.ctx!.decodeAudioData(await res.arrayBuffer());
        this.recorded.set(id, buffer);
      } catch {
        /* fall back to the synthesised bark */
      }
    }
  }

  play(name: SoundName, pitch = 1, volume = 1, who?: string) {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    switch (name) {
      case 'bark': {
        const recording = who ? this.recorded.get(who) : undefined;
        if (recording) {
          const src = ctx.createBufferSource();
          src.buffer = recording;
          src.playbackRate.value = 0.95 + Math.random() * 0.1;
          const amp = ctx.createGain();
          amp.gain.value = volume;
          src.connect(amp);
          amp.connect(this.master);
          src.start(t);
        } else {
          this.bark(pitch, volume, t);
        }
        break;
      }
      case 'bell':
        this.tone('sine', [[0, 659]], 0.9, 0.3, t);
        this.tone('triangle', [[0, 1318]], 0.5, 0.06, t);
        this.tone('sine', [[0, 523]], 1.3, 0.3, t + 0.42);
        this.tone('triangle', [[0, 1046]], 0.7, 0.06, t + 0.42);
        break;
      case 'squeak':
        this.tone('sine', [[0, 850 * pitch], [0.07, 1500 * pitch], [0.16, 950 * pitch]], 0.18, 0.13 * volume, t);
        break;
      case 'bounce':
        this.tone('sine', [[0, 210 * pitch], [0.09, 90 * pitch]], 0.12, 0.3 * volume, t);
        break;
      case 'growl':
        this.tone('sawtooth', [[0, 78 * pitch], [0.2, 96 * pitch], [0.4, 70 * pitch]], 0.42, 0.1 * volume, t, 420);
        break;
      case 'splash':
        this.hiss(0.28, 0.35 * volume, t, 900 * pitch);
        this.hiss(0.16, 0.2 * volume, t + 0.03, 2600 * pitch);
        break;
      case 'chitter':
        // A squirrel being rude.
        for (let i = 0; i < 7; i++) {
          this.tone('square', [[0, 2300 + (i % 2) * 500], [0.03, 1700]], 0.04, 0.05, t + i * 0.075 + (i > 3 ? 0.12 : 0), 5000);
        }
        break;
      case 'spray':
        for (let i = 0; i < 6; i++) this.hiss(0.4, 0.16, t + i * 0.3, 3200);
        break;
      case 'pop':
        this.tone('sine', [[0, 420], [0.06, 760]], 0.08, 0.12 * volume, t);
        break;
    }
  }

  /**
   * A bark is a rough, buzzy voice pushed through a mouth that snaps open and shut:
   * the pitch jumps up and falls away, and the mouth's resonances sweep down as it closes.
   * `f0` is the voice: about 200 Hz for a big dog, 600 Hz for a small one.
   */
  private bark(f0: number, volume: number, t: number) {
    const ctx = this.ctx!;
    const big = Math.max(0, Math.min(1, (680 - f0) / 460));
    const f = f0 * (0.93 + Math.random() * 0.14);
    const dur = 0.1 + 0.1 * big;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.9 * volume, t + 0.01);
    out.gain.setValueAtTime(0.9 * volume, t + dur * 0.4);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.master!);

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
      const level_ = ctx.createGain();
      level_.gain.value = level;
      osc.connect(level_);
      level_.connect(voice);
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

  private tone(type: OscillatorType, freq: [number, number][], dur: number, gain: number, t: number, lowpass?: number) {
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
    amp.connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private hiss(dur: number, gain: number, t: number, band: number) {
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

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
