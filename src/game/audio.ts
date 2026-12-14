/**
 * Procedural Web Audio synthesizer for SKYSTRIKE.
 * Generates continuous jet turbine/afterburner/wind, cannon fire, missile whoosh,
 * distance-attenuated explosions, lock/RWR tones, flares, pickups, and subtle zone pulse music.
 * Zero external audio assets required; unlocks safely on first user gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private roarFilter: BiquadFilterNode | null = null;
  private roarGain: GainNode | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentZoneIdx = 1;
  private engineActive = false;
  private lastWarnTime = 0;
  private lastLockBeep = 0;

  private masterVol = 0.75;
  private sfxVol = 0.85;
  private musicVol = 0.45;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVol;
    this.masterGain.connect(ctx.destination);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol;
    this.musicGain.connect(this.masterGain);

    // 2s white noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // Continuous turbine whine
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 140;
    const tFilter = ctx.createBiquadFilter();
    tFilter.type = 'bandpass';
    tFilter.frequency.value = 620;
    tFilter.Q.value = 3.2;
    const tg = ctx.createGain();
    tg.gain.value = 0;
    osc.connect(tFilter).connect(tg).connect(this.sfxGain);
    osc.start();
    this.turbineOsc = osc;
    this.turbineGain = tg;

    // Continuous jet exhaust / wind roar
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'lowpass';
    rf.frequency.value = 320;
    const rg = ctx.createGain();
    rg.gain.value = 0;
    src.connect(rf).connect(rg).connect(this.sfxGain);
    src.start();
    this.roarFilter = rf;
    this.roarGain = rg;

    this.startMusicLoop();
  }

  setVolumes(master: number, sfx: number, music: number): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(master, this.ctx.currentTime, 0.05);
    if (this.sfxGain && this.ctx) this.sfxGain.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.05);
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(music, this.ctx.currentTime, 0.05);
  }

  setZoneMusic(zoneIndex: number): void {
    this.currentZoneIdx = zoneIndex;
  }

  setEngineActive(active: boolean): void {
    this.engineActive = active;
    if (!active && this.ctx && this.turbineGain && this.roarGain) {
      this.turbineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      this.roarGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
  }

  updateEngine(speedNorm: number, afterburner: boolean, gLoad: number): void {
    if (!this.ctx || !this.engineActive || !this.turbineOsc || !this.turbineGain || !this.roarFilter || !this.roarGain) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0, Math.min(1.3, speedNorm));
    this.turbineOsc.frequency.setTargetAtTime(110 + s * 165 + (afterburner ? 65 : 0), now, 0.06);
    this.turbineGain.gain.setTargetAtTime(0.03 + s * 0.035 + (afterburner ? 0.025 : 0), now, 0.06);
    this.roarFilter.frequency.setTargetAtTime(220 + s * 520 + (afterburner ? 680 : 0) + Math.abs(gLoad - 1) * 80, now, 0.06);
    this.roarGain.gain.setTargetAtTime(0.05 + s * 0.07 + (afterburner ? 0.09 : 0), now, 0.06);
  }

  playGun(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1150, now);
    f.frequency.exponentialRampToValueAtTime(320, now + 0.055);
    f.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 1.2, 0.065);
  }

  playMissile(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(2100, now);
    f.frequency.exponentialRampToValueAtTime(480, now + 0.55);
    f.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(now, 0, 0.62);
  }

  playExplosion(distanceM = 100, scale = 1): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const atten = Math.max(0.04, Math.min(1, 1 / (1 + distanceM / 420))) * Math.min(1.4, scale);
    const delay = Math.min(0.45, distanceM / 1800); // subtle speed-of-sound delay
    const now = this.ctx.currentTime + delay;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(580 * (0.6 + 0.4 * atten), now);
    f.frequency.exponentialRampToValueAtTime(65, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.36 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 0.5, 0.92);

    // Sub punch
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.35);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.28 * atten, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(og).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playFlare(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.065;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(f).connect(g).connect(this.sfxGain);
      src.start(t, Math.random(), 0.1);
    }
  }

  playSpecial(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playLockBeep(locked: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const interval = locked ? 0.11 : 0.24;
    if (now - this.lastLockBeep < interval) return;
    this.lastLockBeep = now;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = locked ? 1560 : 980;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(locked ? 0.055 : 0.035, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playMissileWarning(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastWarnTime < 0.28) return;
    this.lastWarnTime = now;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.setValueAtTime(880, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playPickup(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [587, 880, 1174].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.08, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.2);
    });
  }

  playRadioClick(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(now, 0.2, 0.085);
  }

  playUiClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const scales = [
      [55, 65.4, 73.4, 82.4, 98, 110],       // Z1 heroic A minor / D
      [58.3, 61.7, 73.4, 87.3, 92.5, 116.5], // Z2 desert phrygian
      [49, 58.3, 65.4, 73.4, 87.3, 98],      // Z3 cold G minor
      [61.7, 73.4, 82.4, 92.5, 110, 123.5],  // Z4 cyber B minor
      [51.9, 55, 65.4, 77.8, 82.4, 103.8],   // Z5 volcanic dark
    ];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.musicVol <= 0.01) return;
      const now = this.ctx.currentTime;
      const scale = scales[(this.currentZoneIdx - 1) % scales.length];
      const step = this.musicStep++;
      const root = scale[step % 4 === 0 ? 0 : (step * 3) % scale.length];

      // Subtle cinematic bass pulse
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = root;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(this.engineActive ? 290 : 180, now);
      f.frequency.exponentialRampToValueAtTime(90, now + 0.24);
      const g = this.ctx.createGain();
      const amp = this.engineActive ? 0.075 : 0.04;
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(f).connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.27);

      // Sparse atmospheric pad fifth
      if (step % 8 === 0) {
        const pad = this.ctx.createOscillator();
        pad.type = 'triangle';
        pad.frequency.value = scale[3] * 2;
        const pg = this.ctx.createGain();
        pg.gain.setValueAtTime(0.001, now);
        pg.gain.linearRampToValueAtTime(0.03, now + 0.6);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
        pad.connect(pg).connect(this.musicGain);
        pad.start(now);
        pad.stop(now + 2.15);
      }
    }, 280);
  }

  dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const soundEngine = new SoundEngine();
