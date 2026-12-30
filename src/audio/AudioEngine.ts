import config from '../data/config.json';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private volume = config.audio.masterVolume;
  private creakTimer = 4.5;
  private heartbeatTimer = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.reverb = this.createReverb(1.8, 2.4);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = config.audio.reverbWet;
      this.reverb.connect(this.reverbGain);
      this.reverbGain.connect(this.masterGain);

      this.startAmbience();
      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) this.masterGain.gain.value = this.volume;
  }

  private createNoiseBuffer(duration: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createReverb(duration: number, decay: number): ConvolverNode {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = impulse;
    return conv;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = config.audio.ambientGain;
    this.ambientGain.connect(this.masterGain);

    // Cold industrial drone
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 46;
    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'lowpass';
    f1.frequency.value = 110;
    const g1 = this.ctx.createGain();
    g1.gain.value = 0.22;
    osc1.connect(f1);
    f1.connect(g1);
    g1.connect(this.ambientGain);
    osc1.start();

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 69.2;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.08;
    osc2.connect(g2);
    g2.connect(this.ambientGain);
    osc2.start();

    // Proximity static/geiger loop
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 3.0;
    this.staticGain = this.ctx.createGain();
    this.staticGain.gain.value = 0.0;
    src.connect(bp);
    bp.connect(this.staticGain);
    this.staticGain.connect(this.masterGain);
    src.start();
  }

  public update(dt: number, nearestEnemyDist: number, hpRatio: number): void {
    if (!this.ctx || !this.unlocked) return;

    // Proximity static
    if (this.staticGain) {
      const target = nearestEnemyDist < 9 ? Math.max(0, (1 - nearestEnemyDist / 9) * 0.055) : 0;
      this.staticGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }

    // Distant metal creak
    this.creakTimer -= dt;
    if (this.creakTimer <= 0) {
      this.creakTimer = 8 + Math.random() * 11;
      this.playMetalCreak();
    }

    // Low HP heartbeat
    if (hpRatio < 0.42 && hpRatio > 0) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.55 + hpRatio * 1.1;
        this.playHeartbeat(0.18 + (1 - hpRatio) * 0.25);
      }
    }
  }

  private playMetalCreak(): void {
    if (!this.ctx || !this.reverb) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(75 + Math.random() * 40, now + 0.85);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 380;
    bp.Q.value = 9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.reverb);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  private playHeartbeat(gainVal: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (const offset of [0, 0.19]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(offset === 0 ? 64 : 54, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainVal, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    }
  }

  private connectOutput(node: AudioNode, useReverb = true): void {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (useReverb && this.reverb) node.connect(this.reverb);
  }

  public playFootstep(isGrate: boolean, volumeScale = 1.0): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = isGrate ? 'bandpass' : 'lowpass';
    filter.frequency.value = isGrate ? 1400 + Math.random() * 250 : 320 + Math.random() * 120;
    filter.Q.value = isGrate ? 5.0 : 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime((isGrate ? 0.14 : 0.12) * volumeScale, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGrate ? 0.08 : 0.11));
    src.connect(filter);
    filter.connect(g);
    this.connectOutput(g, true);
    src.start(now);
    src.stop(now + 0.13);
  }

  public playPistol(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(bp);
    bp.connect(g);
    this.connectOutput(g, true);
    src.start(now);
    src.stop(now + 0.18);

    // Punch oscillator
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.42, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(og);
    this.connectOutput(og, false);
    osc.start(now);
    osc.stop(now + 0.13);

    // Shell casing clink
    const clink = this.ctx.createOscillator();
    clink.type = 'sine';
    clink.frequency.setValueAtTime(3400 + Math.random() * 500, now + 0.24);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.035, now + 0.24);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    clink.connect(cg);
    this.connectOutput(cg, true);
    clink.start(now + 0.24);
    clink.stop(now + 0.31);
  }

  public playShotgun(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(lp);
    lp.connect(g);
    this.connectOutput(g, true);
    src.start(now);
    src.stop(now + 0.4);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.26);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.55, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(og);
    this.connectOutput(og, false);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playKnife(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(650, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp);
    bp.connect(g);
    this.connectOutput(g, false);
    src.start(now);
    src.stop(now + 0.14);
  }

  public playReload(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [t, freq] of [[0, 620], [0.24, 980]] as [number, number][]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.06);
      osc.connect(g);
      this.connectOutput(g, false);
      osc.start(now + t);
      osc.stop(now + t + 0.07);
    }
  }

  public playClick(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1150, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    this.connectOutput(g, false);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playDoorSlam(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playCritical(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playKick(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.68, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.26);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(lp);
    lp.connect(ng);
    this.connectOutput(ng, true);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playEnemyAlert(distance: number): void {
    if (!this.ctx) return;
    const atten = Math.max(0.05, Math.min(1, 1 - distance / 18));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110 + Math.random() * 45, now);
    osc.frequency.linearRampToValueAtTime(72, now + 0.35);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(lp);
    lp.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playPowerSwitch(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.75);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.88);
  }

  public playLampBuzz(distance: number): void {
    if (!this.ctx || !this.unlocked) return;
    if (distance > 16) return;
    const atten = Math.max(0.02, Math.min(1, 1 - distance / 16));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120 + (Math.random() - 0.5) * 28, now);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = 3.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(bp);
    bp.connect(g);
    this.connectOutput(g, true);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playPickup(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const [t, f] of [[0, 620], [0.07, 880]] as [number, number][]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.1);
      osc.connect(g);
      this.connectOutput(g, false);
      osc.start(now + t);
      osc.stop(now + t + 0.11);
    }
  }
}
