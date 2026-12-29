export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private ambientStarted = false;
  private ringTimer: number | null = null;

  public unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.noiseBuf = this.createNoiseBuffer(this.ctx, 2.0);
      this.startAmbience();
    } catch {
      this.ctx = null;
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.waterGain && this.ctx) {
      this.waterGain.gain.setTargetAtTime(m ? 0 : 0.04, this.ctx.currentTime, 0.15);
    }
    if (this.rainGain && this.ctx && m) {
      this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
  }

  public isMuted() {
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbience() {
    if (!this.ctx || !this.noiseBuf || this.ambientStarted) return;
    this.ambientStarted = true;

    // Gentle filtered river/waterfall rush
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = this.noiseBuf;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 620;
    waterFilter.Q.value = 0.7;
    this.waterGain = this.ctx.createGain();
    this.waterGain.gain.value = 0;
    waterSrc.connect(waterFilter).connect(this.waterGain).connect(this.ctx.destination);
    waterSrc.start();

    // Dynamic rain noise channel
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuf;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1400;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter).connect(this.rainGain).connect(this.ctx.destination);
    rainSrc.start();
  }

  public updateAmbience(waterProximity: number, rainIntensity: number) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.waterGain) {
      const targetW = Math.min(0.11, 0.01 + waterProximity * 0.09);
      this.waterGain.gain.setTargetAtTime(targetW, now, 0.25);
    }
    if (this.rainGain) {
      const targetR = Math.min(0.085, rainIntensity * 0.08);
      this.rainGain.gain.setTargetAtTime(targetR, now, 0.25);
    }
  }

  public playChop() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    // Wooden thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const pitch = 135 + (Math.random() - 0.5) * 28;
    osc.frequency.setValueAtTime(pitch * 1.4, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.5, t + 0.11);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);

    // Crisp splinter crack
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1350 + Math.random() * 450;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    n.connect(f).connect(ng).connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 0.09);
  }

  public playMine() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    const freq = 760 + Math.random() * 190;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, t + 0.09);
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 500;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(f).connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playStep(surface: string, hoof = false) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    if (hoof) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210 + Math.random() * 40, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.055);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
      return;
    }
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value =
      surface === 'water' ? 950 : surface === 'wood' ? 420 : surface === 'snow' ? 1800 : 680;
    f.Q.value = surface === 'wood' ? 2.4 : 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(surface === 'water' ? 0.09 : 0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    n.connect(f).connect(g).connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 0.075);
  }

  public playSplash() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(360, t + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    n.connect(f).connect(g).connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 0.34);
  }

  public playBuild() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [220, 330].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.06);
      g.gain.setValueAtTime(0.14, t + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.14);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.15);
    });
  }

  public playPickup() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(840, t + 0.11);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playHit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playCaptureFanfare() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [392, 493.88, 587.33, 783.99].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      g.gain.setValueAtTime(0.16, t + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.35);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.38);
    });
  }

  public playThunder() {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(220, t);
    f.frequency.exponentialRampToValueAtTime(60, t + 1.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    n.connect(f).connect(g).connect(this.ctx.destination);
    n.start(t);
    n.stop(t + 1.6);
  }

  public playClick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, t);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public startRingtone() {
    this.stopRingtone();
    const playChime = () => {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      [659.25, 880].forEach((freq, i) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + i * 0.14);
        g.gain.setValueAtTime(0.11, t + i * 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 0.25);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + i * 0.14);
        osc.stop(t + i * 0.14 + 0.28);
      });
    };
    playChime();
    this.ringTimer = window.setInterval(playChime, 1600);
  }

  public stopRingtone() {
    if (this.ringTimer !== null) {
      clearInterval(this.ringTimer);
      this.ringTimer = null;
    }
  }

  public dispose() {
    this.stopRingtone();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
