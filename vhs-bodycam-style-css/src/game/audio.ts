/**
 * Single shared audio manager.
 * Every sound in the game (ambient hum, UI clicks, flashlight clicks,
 * low-battery buzz) routes through this one AudioContext.
 */
class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientStarted = false;
  private lastBuzz = 0;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === "suspended") void ctx.resume();
  }

  suspend() {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  /** Low, oppressive room tone. */
  startAmbient() {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (this.ambientStarted) {
      this.resume();
      return;
    }
    this.ambientStarted = true;

    const hum = ctx.createOscillator();
    hum.type = "sawtooth";
    hum.frequency.value = 60;

    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.value = 120;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 160;

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = 0.03;

    hum.connect(filter);
    sub.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.master);
    hum.start();
    sub.start();
  }

  private noiseBurst(opts: {
    duration: number;
    freq: number;
    q: number;
    gain: number;
    delay?: number;
    type?: BiquadFilterType;
  }) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + (opts.delay ?? 0);
    const length = Math.max(1, Math.floor(ctx.sampleRate * opts.duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? "bandpass";
    filter.frequency.setValueAtTime(opts.freq, start);
    filter.Q.setValueAtTime(opts.q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.gain, start);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(start);
    src.stop(start + opts.duration + 0.02);
  }

  /** Menu / UI click (two-stage tape button). */
  uiClick() {
    this.noiseBurst({ duration: 0.04, freq: 1000, q: 3, gain: 0.09 });
    this.noiseBurst({ duration: 0.04, freq: 900, q: 3, gain: 0.07, delay: 0.09 });
  }

  /** Crisp mechanical switch: flashlight powering ON. */
  flashlightOn() {
    this.noiseBurst({ duration: 0.035, freq: 2400, q: 7, gain: 0.16 });
    this.noiseBurst({ duration: 0.05, freq: 620, q: 2.2, gain: 0.09, delay: 0.02 });
  }

  /** Slightly duller switch: flashlight powering OFF. */
  flashlightOff() {
    this.noiseBurst({ duration: 0.03, freq: 1500, q: 6, gain: 0.12 });
    this.noiseBurst({ duration: 0.045, freq: 380, q: 2, gain: 0.07, delay: 0.015 });
  }

  /** Very subtle failing-electronics buzz, rate limited. */
  lowBatteryBuzz(now: number) {
    if (now - this.lastBuzz < 2.2) return;
    this.lastBuzz = now;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    osc.type = "square";
    osc.frequency.value = 88 + Math.random() * 40;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.012, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.master = null;
      this.ambientGain = null;
      this.ambientStarted = false;
    }
  }
}

export const audio = new AudioManager();
