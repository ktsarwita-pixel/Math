export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private chaseGain: GainNode | null = null;
  private chaseOsc1: OscillatorNode | null = null;
  private chaseOsc2: OscillatorNode | null = null;

  private muted = false;
  private started = false;
  private heartbeatTimer = 0;
  private clockTimer = 0;
  private clockTick = false;
  private gramoTimer = 0;
  private gramoStep = 0;
  private creakTimer = 11;

  // Haunting detuned minor/pelog-like vintage lullaby frequencies (Hz)
  private readonly lullaby = [
    329.6, 311.1, 261.6, 246.9, 261.6, 311.1, 246.9, 0,
    293.7, 261.6, 246.9, 207.6, 220.0, 246.9, 196.0, 0,
  ];

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.started && this.ctx) {
        this.setupContinuous();
        this.started = true;
      }
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private setupContinuous(): void {
    const ctx = this.ctx!;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.compressor.connect(this.master);
    this.master.connect(ctx.destination);

    // 3-second reusable pink-ish noise buffer
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;
    }
    this.noiseBuffer = buf;

    // Continuous rain loop
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = 680;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.compressor);
    rainSrc.start();

    // Eerie beating sub-bass drone
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 140;
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.14;

    const d1 = ctx.createOscillator();
    d1.type = 'sawtooth';
    d1.frequency.value = 43.65;
    const d2 = ctx.createOscillator();
    d2.type = 'triangle';
    d2.frequency.value = 45.1;
    const d3 = ctx.createOscillator();
    d3.type = 'sine';
    d3.frequency.value = 65.4;

    const d3g = ctx.createGain();
    d3g.gain.value = 0.35;
    d1.connect(this.droneFilter);
    d2.connect(this.droneFilter);
    d3.connect(d3g);
    d3g.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.compressor);
    d1.start();
    d2.start();
    d3.start();

    // Dissonant chase tension layer (silent until chase)
    this.chaseGain = ctx.createGain();
    this.chaseGain.gain.value = 0;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 520;
    cf.Q.value = 3.2;

    this.chaseOsc1 = ctx.createOscillator();
    this.chaseOsc1.type = 'sawtooth';
    this.chaseOsc1.frequency.value = 116.5;
    this.chaseOsc2 = ctx.createOscillator();
    this.chaseOsc2.type = 'sawtooth';
    this.chaseOsc2.frequency.value = 123.8; // tense minor-second rub

    this.chaseOsc1.connect(cf);
    this.chaseOsc2.connect(cf);
    cf.connect(this.chaseGain);
    this.chaseGain.connect(this.compressor);
    this.chaseOsc1.start();
    this.chaseOsc2.start();
  }

  private makePanner(pan: number): AudioNode {
    const ctx = this.ctx!;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.compressor!);
      return p;
    }
    return this.compressor!;
  }

  public computeSpatial(
    srcX: number,
    srcZ: number,
    px: number,
    pz: number,
    pYaw: number,
    maxDist: number
  ): { gain: number; pan: number } {
    const dx = srcX - px;
    const dz = srcZ - pz;
    const dist = Math.hypot(dx, dz);
    if (dist >= maxDist) return { gain: 0, pan: 0 };
    const gain = Math.pow(1 - dist / maxDist, 1.45);
    // Player right vector when forward = (-sin(yaw), -cos(yaw)) is (cos(yaw), -sin(yaw))
    const rx = Math.cos(pYaw);
    const rz = -Math.sin(pYaw);
    const pan = dist > 0.05 ? (dx * rx + dz * rz) / dist : 0;
    return { gain, pan };
  }

  public update(
    dt: number,
    opts: {
      active: boolean;
      isOutdoor: boolean;
      danger: number;
      chasing: boolean;
      hiding: boolean;
      px: number;
      pz: number;
      pYaw: number;
      gramoActive: boolean;
      gramoX: number;
      gramoZ: number;
      clockX: number;
      clockZ: number;
      time: number;
    }
  ): void {
    if (!this.ctx || !this.started || !this.compressor) return;
    const now = this.ctx.currentTime;

    // Rain indoor vs outdoor
    if (this.rainFilter && this.rainGain) {
      const targetFreq = opts.isOutdoor ? 2600 : opts.hiding ? 380 : 720;
      const targetGain = opts.isOutdoor ? 0.34 : opts.hiding ? 0.11 : 0.17;
      this.rainFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
      this.rainGain.gain.setTargetAtTime(targetGain, now, 0.25);
    }

    // Sub-bass drone swells with danger
    if (this.droneGain && this.droneFilter) {
      const dg = 0.12 + opts.danger * 0.24;
      const df = 120 + opts.danger * 260;
      this.droneGain.gain.setTargetAtTime(dg, now, 0.2);
      this.droneFilter.frequency.setTargetAtTime(df, now, 0.2);
    }

    // Chase pulsing dissonant layer
    if (this.chaseGain && this.chaseOsc1 && this.chaseOsc2) {
      const pulse = 0.65 + 0.35 * Math.sin(opts.time * 9.5);
      const cg = opts.active && opts.chasing ? 0.18 * pulse : 0;
      this.chaseGain.gain.setTargetAtTime(cg, now, 0.12);
      if (opts.chasing) {
        this.chaseOsc1.frequency.setTargetAtTime(116.5 + Math.sin(opts.time * 3.2) * 8, now, 0.08);
        this.chaseOsc2.frequency.setTargetAtTime(124.2 + Math.cos(opts.time * 4.1) * 9, now, 0.08);
      }
    }

    if (!opts.active) return;

    // Heartbeat when danger > 0.18 or hiding while Amena is nearby
    const fear = Math.max(opts.danger, opts.hiding && opts.danger > 0.08 ? opts.danger + 0.2 : 0);
    if (fear > 0.2) {
      const bpm = 64 + Math.min(1, fear) * 92;
      const interval = 60 / bpm;
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        this.playHeartbeat(Math.min(1, (fear - 0.15) * 1.15));
      }
    } else {
      this.heartbeatTimer = 0.2;
    }

    // Grandfather clock tick-tock
    this.clockTimer -= dt;
    if (this.clockTimer <= 0) {
      this.clockTimer = 1.0;
      this.clockTick = !this.clockTick;
      const sp = this.computeSpatial(opts.clockX, opts.clockZ, opts.px, opts.pz, opts.pYaw, 11);
      if (sp.gain > 0.02) {
        this.playClockTick(this.clockTick, sp.gain * 0.14, sp.pan);
      }
    }

    // Warped vintage gramophone lullaby in SW Parlor
    if (opts.gramoActive) {
      this.gramoTimer -= dt;
      if (this.gramoTimer <= 0) {
        this.gramoTimer = 0.72;
        const freq = this.lullaby[this.gramoStep % this.lullaby.length];
        this.gramoStep++;
        if (freq > 0) {
          const sp = this.computeSpatial(
            opts.gramoX,
            opts.gramoZ,
            opts.px,
            opts.pz,
            opts.pYaw,
            15.5
          );
          if (sp.gain > 0.015) {
            this.playGramoNote(freq, sp.gain * 0.11, sp.pan);
          }
        }
      }
    }

    // Occasional eerie old-house wooden creak
    this.creakTimer -= dt;
    if (this.creakTimer <= 0) {
      this.creakTimer = 12 + Math.random() * 14;
      if (!opts.isOutdoor) {
        this.playWoodCreak(0.08 + Math.random() * 0.06, (Math.random() - 0.5) * 1.4);
      }
    }
  }

  // Iconic Pengabdi Setan brass handbell ("kring-kring!")
  public playBell(gain = 0.55, pan = 0, rings = 2): void {
    if (!this.ctx || !this.started) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.makePanner(pan);
    const partials = [
      { f: 1180, a: 0.42, d: 0.95 },
      { f: 2410, a: 0.34, d: 0.72 },
      { f: 3690, a: 0.22, d: 0.48 },
      { f: 5120, a: 0.12, d: 0.28 },
    ];

    for (let r = 0; r < rings; r++) {
      const t0 = now + r * 0.17 + (r % 2) * 0.02;
      const pitchJitter = 1 + (Math.random() - 0.5) * 0.022;
      for (const p of partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f * pitchJitter, t0);
        osc.frequency.exponentialRampToValueAtTime(p.f * pitchJitter * 0.992, t0 + p.d);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(p.a * gain, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.d);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + p.d + 0.02);
      }
    }
  }

  private playHeartbeat(intensity: number): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const beat = (offset: number, amp: number, f0: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(amp * intensity, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      osc.connect(g);
      g.connect(this.compressor!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    };
    beat(0, 0.55, 68);
    beat(0.18, 0.36, 56);
  }

  private playClockTick(high: boolean, gain: number, pan: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.makePanner(pan);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 920 : 690, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.035);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  private playGramoNote(freq: number, gain: number, pan: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.makePanner(pan);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1050;
    filter.Q.value = 1.6;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const wobble = 1 + (Math.random() - 0.5) * 0.03;
    osc.frequency.setValueAtTime(freq * wobble, now);
    osc.frequency.linearRampToValueAtTime(freq * (wobble - 0.018), now + 0.65);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  public playFootstep(outdoor: boolean, sprinting: boolean, crouching: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = crouching ? 0.06 : sprinting ? 0.24 : 0.13;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = outdoor
      ? 950 + Math.random() * 450
      : 320 + Math.random() * 180;
    filter.Q.value = outdoor ? 0.9 : 2.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (outdoor ? 0.14 : 0.09));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 2, 0.18);

    // Subtle low heel thump indoors
    if (!outdoor) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.07);
      const og = ctx.createGain();
      og.gain.setValueAtTime(vol * 0.65, now);
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.connect(og);
      og.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  }

  public playClick(on: boolean): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1500 : 1050, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playWoodCreak(gain = 0.22, pan = 0): void {
    if (!this.ctx || !this.started) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.makePanner(pan);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 140 + Math.random() * 90;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.45, now + 0.18);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 0.42);

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 620;
    f.Q.value = 5.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    osc.connect(f);
    f.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playThunder(intensity = 0.7): void {
    if (!this.ctx || !this.noiseBuffer || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(520, now);
    f.frequency.exponentialRampToValueAtTime(90, now + 2.6);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.55 * intensity, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);

    src.connect(f);
    f.connect(g);
    g.connect(this.compressor);
    src.start(now);
    src.stop(now + 3.0);
  }

  public playWhisper(gain = 0.25, pan = 0): void {
    if (!this.ctx || !this.noiseBuffer || !this.started) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.makePanner(pan);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 7;
    // Formant sweep mimicking breathy "a-me-na"
    f.frequency.setValueAtTime(750, now);
    f.frequency.linearRampToValueAtTime(1650, now + 0.45);
    f.frequency.linearRampToValueAtTime(900, now + 0.95);
    f.frequency.linearRampToValueAtTime(620, now + 1.35);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.25);
    g.gain.linearRampToValueAtTime(gain * 0.45, now + 0.6);
    g.gain.linearRampToValueAtTime(gain * 0.85, now + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 1.2, 1.5);
  }

  public playSpotSting(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = [466.16, 493.88, 698.46, 987.77];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.94, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.98, now + 1.1);

      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1350;
      f.Q.value = 2.0;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      osc.connect(f);
      f.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 1.2);
    }
    // Sub drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.65);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.45, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    sub.connect(sg);
    sg.connect(this.compressor);
    sub.start(now);
    sub.stop(now + 0.75);
  }

  public playRelicPickup(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Deep Javanese gong-like resonance + eerie chime
    for (const [f, a, d] of [
      [146.8, 0.35, 1.8],
      [220, 0.2, 1.4],
      [293.6, 0.14, 1.1],
      [622.2, 0.12, 0.9],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.97, now + d);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(a, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + d + 0.05);
    }
    this.playWhisper(0.22, (Math.random() - 0.5) * 0.8);
  }

  public playWellSeal(): void {
    if (!this.ctx || !this.compressor) return;
    this.playThunder(0.95);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Massive resonant gong + wailing release
    for (const [f, a] of [
      [98, 0.45],
      [147, 0.28],
      [196, 0.2],
      [277, 0.16],
      [554, 0.1],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 2.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(a, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 2.8);
    }
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Frantic distorted brass bell burst
    this.playBell(0.85, 0, 6);

    // Visceral initial transient crack / slap
    if (this.noiseBuffer) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1900;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.95, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      crack.connect(hp);
      hp.connect(cg);
      cg.connect(this.compressor);
      crack.start(now, 0, 0.14);
    }

    // Harsh dissonant shriek cluster (metallic horror violin screech + demonic formant drop)
    const shriekFreqs = [580, 842, 1265, 1790, 2440, 3120];
    for (const f of shriekFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.68, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, now + 0.09);
      osc.frequency.linearRampToValueAtTime(f * 0.9, now + 0.68);
      osc.frequency.exponentialRampToValueAtTime(f * 1.22, now + 1.38);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.01);
      g.gain.setValueAtTime(0.18, now + 0.62);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.48);

      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 1.52);
    }

    // Layered guttural scream noise sweep
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2100, now);
      bp.frequency.exponentialRampToValueAtTime(820, now + 1.25);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.75, now + 0.015);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.compressor);
      src.start(now, 0, 1.5);
    }

    // Double chest-rattling sub-bass slam (initial hit + grabbing lunge)
    for (const [offset, startF, peak] of [
      [0, 160, 0.9],
      [1.14, 125, 0.75],
    ]) {
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(startF, now + offset);
      sub.frequency.exponentialRampToValueAtTime(24, now + offset + 0.75);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now + offset);
      sg.gain.linearRampToValueAtTime(peak, now + offset + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.85);
      sub.connect(sg);
      sg.connect(this.compressor);
      sub.start(now + offset);
      sub.stop(now + offset + 0.9);
    }
  }

  public playEscape(): void {
    if (!this.ctx || !this.compressor) return;
    this.playWoodCreak(0.32, 0);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Somber relieving dawn chord (minor -> open fifth)
    for (const [f, a] of [
      [146.8, 0.22],
      [220.0, 0.18],
      [293.6, 0.14],
      [440.0, 0.1],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(a, now + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 3.3);
    }
  }

  public dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.started = false;
  }
}
