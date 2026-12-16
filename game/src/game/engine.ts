import * as THREE from 'three';
import { AmenaAI } from './amenaAI';
import { createAmenaModel, type AmenaRig } from './amenaModel';
import { HorrorAudio } from './audio';
import {
  CLOCK_POS,
  FRONT_DOOR_POS,
  findNavPath,
  findNearestNavNode,
  getRoomAt,
  GRAMOPHONE_POS,
  PLAYER_SPAWN,
  RELICS,
  resolveCircleCollisions,
  WARDROBES,
  WELL_POS,
} from './mapData';

function botLerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

const BOT_NAMES = ['Sinta', 'Budi', 'Ayu', 'Rizky', 'Dewi', 'Bimo', 'Laras', 'Galih'];
import { createTexturePack, type TexturePack } from './textures';
import type {
  AmenaState,
  BellCue,
  Difficulty,
  GamePhase,
  HudSnapshot,
  InteractPrompt,
  ObjectiveStage,
  RelicId,
  WardrobeDef,
} from './types';
import { buildWorld, type WorldHandles } from './worldBuilder';

const BEST_TIME_KEY = 'amena_pengabdi_best_v1';

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore
  }
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private isMobile: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: TexturePack;
  private world: WorldHandles;
  private amena: AmenaRig;
  private ai: AmenaAI;
  private audio: HorrorAudio;

  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private flashYaw = 0;
  private flashPitch = 0;

  private phase: GamePhase = 'title';
  private difficulty: Difficulty = 'normal';
  private stage: ObjectiveStage = 'relics';
  private collected = new Set<RelicId>();
  private wellSealed = false;

  // Player state
  private px = PLAYER_SPAWN.x;
  private pz = PLAYER_SPAWN.z;
  private py = 1.64;
  private yaw = PLAYER_SPAWN.yaw;
  private pitch = 0;
  private stamina = 1;
  private staminaExhausted = false;
  private crouching = false;
  private sprintToggle = false;
  private flashlightOn = true;
  private hidingWardrobe: WardrobeDef | null = null;
  private bobPhase = 0;
  private stepAccum = 0;
  private danger = 0;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private pointerLocked = false;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // FX & timers
  private rafId = 0;
  private lastTime = 0;
  private simTime = 0;
  private elapsedSec = 0;
  private hudTimer = 0;
  private lightning = 0;
  private lightningTimer = 5.5;
  private thunderPending = -1;
  private flickerBurst = 0;
  private jumpscareTimer = 0;
  private scareCamPos = new THREE.Vector3();
  private scareDir = new THREE.Vector3(0, 0, -1);
  private toast: string | null = null;
  private toastTimer = 0;
  private toastId = 0;
  private currentPrompt: InteractPrompt | null = null;
  private bellCues: { id: number; x: number; z: number; strength: number; t: number; dur: number }[] = [];
  private nextBellId = 1;
  private bestTimeSec: number | null = null;
  private disposed = false;
  private tmpVec = new THREE.Vector3();

  // Cinematic cutscene state (intro / caught-epilogue / escape ending)
  private csKind: 'intro' | 'caught' | 'escape' | null = null;
  private csShots: {
    dur: number;
    p0: THREE.Vector3;
    p1: THREE.Vector3;
    l0: THREE.Vector3;
    l1: THREE.Vector3;
    fov0: number;
    fov1: number;
    roll0: number;
    roll1: number;
    amenaPos: [number, number, number];
    amenaYaw: number;
    amenaState: AmenaState;
    amenaTiltX?: number;
    outdoor?: boolean;
    lightIntensity?: number;
  }[] = [];
  private csSubs: { t0: number; t1: number; text: string }[] = [];
  private csT = 0;
  private csTotal = 0;
  private csSubtitle = '';
  private csFade = 0;
  private csOnDone: (() => void) | null = null;
  private csLook = new THREE.Vector3();
  private csRangBell = false;
  private csLastShot = -1;

  // Spectator (self-playing bot) state
  private spectator = false;
  private botName = 'Sinta';
  private botPlan: { x: number; z: number }[] = [];
  private botTargetKey = '';
  private botRepath = 0;
  private botStuckTime = 0;
  private botLastWpDist = Infinity;
  private botInteractCd = 0;
  private botFleeing = false;

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;
    this.isMobile =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        window.innerWidth <= 900);

    try {
      const saved = localStorage.getItem(BEST_TIME_KEY);
      if (saved) {
        const n = parseFloat(saved);
        if (Number.isFinite(n) && n > 0) this.bestTimeSec = n;
      }
    } catch {
      // ignore storage errors
    }

    // Renderer — tuned aggressively for mobile FPS (no shadow pass, smart DPR cap, no stencil)
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = this.isMobile
      ? Math.min(rawDpr, window.innerWidth * rawDpr > 900 ? 1.0 : 1.15)
      : Math.min(rawDpr, 1.75);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile && dpr > 1,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.35;
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & moody indigo-charcoal atmospheric fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090e14);
    this.scene.fog = new THREE.FogExp2(0x0a1016, this.isMobile ? 0.054 : 0.046);

    // Camera
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(
      this.computeBaseFov(w, h),
      w / Math.max(1, h),
      0.06,
      this.isMobile ? 42 : 60
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Player's vintage warm-ivory flashlight (no shadow map for perf; cone + fog sell the look)
    this.flashlight = new THREE.SpotLight(0xfff0d2, 26, 24, Math.PI * 0.28, 0.58, 1.2);
    this.flashlight.castShadow = false;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Build procedural textures, house world, Amena, audio, and AI
    this.tex = createTexturePack();
    this.world = buildWorld(this.scene, this.tex, this.isMobile);
    this.amena = createAmenaModel(this.tex);
    this.scene.add(this.amena.root);
    this.audio = new HorrorAudio();
    // Pre-compile WebGL shaders once so first chase/jumpscare never hitches on mobile
    this.renderer.compile(this.scene, this.camera);

    this.ai = new AmenaAI({
      onBell: (x, z, rings, strength) => {
        const sp = this.audio.computeSpatial(x, z, this.px, this.pz, this.yaw, 28);
        this.audio.playBell(Math.max(0.12, sp.gain * 0.72 * strength), sp.pan, rings);
        this.bellCues.push({
          id: this.nextBellId++,
          x,
          z,
          strength: Math.max(0.25, Math.min(1, sp.gain * 1.15 * strength)),
          t: 0,
          dur: 2.3,
        });
        if (sp.gain > 0.35) vibrate([40, 60, 40]);
      },
      onSpot: () => {
        this.audio.playSpotSting();
        this.flickerBurst = 0.9;
        vibrate([90, 50, 110]);
      },
      onWhisper: (x, z) => {
        const sp = this.audio.computeSpatial(x, z, this.px, this.pz, this.yaw, 12);
        this.audio.playWhisper(Math.max(0.08, sp.gain * 0.32), sp.pan);
      },
      onIntroFlash: () => {
        this.triggerLightning(true);
      },
      onCatch: () => {
        this.triggerJumpscare();
      },
    });

    this.setupTitlePose();
    this.bindEvents();
    this.emitHud();

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private computeBaseFov(w: number, h: number): number {
    return h > w ? 78 : 69;
  }

  private setupTitlePose(): void {
    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.amena.root.position.set(0, 0, -3.2);
    this.amena.root.rotation.set(0, 0, 0); // faces +Z down the grand hallway
    this.flashlight.intensity = 13;
    this.camera.position.set(0, 1.62, 5.2);
    this.camera.rotation.set(-0.02, 0, 0);
  }

  private showToast(msg: string, dur = 3.2): void {
    this.toast = msg;
    this.toastTimer = dur;
    this.toastId++;
  }

  private triggerLightning(withThunder = true): void {
    this.lightning = 1.0;
    if (withThunder) {
      this.thunderPending = 0.55 + Math.random() * 0.9;
    }
  }

  // ==================== PUBLIC CONTROLS ====================
  public startSpectator(): void {
    // A calm self-playing bot run (always Normal) so watching never punishes the viewer
    this.startGame('normal', true);
    this.spectator = true;
    // Keep the OS cursor free so the viewer can use the Stop button & watch calmly
    this.exitPointerLockSafe();
    this.botName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    this.botPlan = [];
    this.botTargetKey = '';
    this.botRepath = 0;
    this.botStuckTime = 0;
    this.botLastWpDist = Infinity;
    this.botInteractCd = 0.6;
    this.sprintToggle = false;
    this.showToast(
      `Saksikan ${this.botName.toUpperCase()} bertahan — bot penonton. Bersantai dan bernapas.`,
      4.8
    );
    this.emitHud();
  }

  public startGame(difficulty?: Difficulty, skipCutscene = false): void {
    if (difficulty) this.difficulty = difficulty;
    this.audio.unlock();
    this.phase = 'playing';
    this.stage = 'relics';
    this.collected.clear();
    this.wellSealed = false;
    this.spectator = false;
    this.botName = 'Sinta';
    this.botPlan = [];
    this.botTargetKey = '';
    this.botRepath = 0;
    this.botStuckTime = 0;
    this.botLastWpDist = Infinity;
    this.botInteractCd = 0;
    this.botFleeing = false;

    this.px = PLAYER_SPAWN.x;
    this.pz = PLAYER_SPAWN.z;
    this.py = 1.64;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = -0.02;
    this.flashYaw = this.yaw;
    this.flashPitch = this.pitch;
    this.stamina = 1;
    this.staminaExhausted = false;
    this.crouching = false;
    this.sprintToggle = false;
    this.flashlightOn = true;
    this.hidingWardrobe = null;
    this.bobPhase = 0;
    this.stepAccum = 0;
    this.danger = 0;
    this.elapsedSec = 0;
    this.flickerBurst = 0;
    this.bellCues = [];
    this.joyX = 0;
    this.joyY = 0;
    this.keys.clear();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.fov = this.computeBaseFov(w, h);
    this.camera.updateProjectionMatrix();

    this.world.reset();
    this.ai.reset(this.difficulty);
    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.amena.root.position.set(this.ai.x, 0, this.ai.z);
    this.amena.root.rotation.set(0, this.ai.yaw, 0);

    // Humans get the opening cinematic; the spectator bot jumps straight in
    if (this.spectator || skipCutscene) {
      this.beginPlay();
    } else {
      this.playIntroCutscene();
    }
  }

  private beginPlay(): void {
    this.phase = 'playing';
    this.ai.skipIntro();
    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.amena.root.position.set(this.ai.x, 0, this.ai.z);
    this.amena.root.rotation.set(0, this.ai.yaw, 0);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.fov = this.computeBaseFov(w, h);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.px, this.py, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.showToast(
      `Temukan ${RELICS.length} relik bertakut. Sembunyi di dalam lemari saat lonceng berbunyi.`,
      4.4
    );
    if (!this.isMobile) {
      this.requestPointerLockSafe();
    }
    this.emitHud();
  }

  public setDifficulty(d: Difficulty): void {
    this.difficulty = d;
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.spectator) return; // spectator mode never pauses; Esc exits to title
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.exitPointerLockSafe();
      this.emitHud();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.unlock();
      if (!this.isMobile) this.requestPointerLockSafe();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.spectator = false;
    this.botPlan = [];
    this.botTargetKey = '';
    this.hidingWardrobe = null;
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.exitPointerLockSafe();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.fov = this.computeBaseFov(w, h);
    this.camera.updateProjectionMatrix();
    this.world.reset();
    this.setupTitlePose();
    this.emitHud();
  }

  // ==================== CINEMATIC CUTSCENES (MULTI-SHOT, ZERO WALL CLIPPING) ====================
  private playCutscene(
    kind: 'intro' | 'caught' | 'escape',
    shots: typeof this.csShots,
    subs: { t0: number; t1: number; text: string }[],
    onDone: () => void
  ): void {
    this.phase = 'cutscene';
    this.csKind = kind;
    this.csShots = shots;
    this.csSubs = subs;
    this.csT = 0;
    this.csTotal = shots.reduce((a, b) => a + b.dur, 0);
    this.csSubtitle = subs.length > 0 ? subs[0].text : '';
    this.csFade = 1;
    this.csOnDone = onDone;
    this.csRangBell = false;
    this.csLastShot = -1;
    this.exitPointerLockSafe();
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.emitHud();
  }

  public skipCutscene(): void {
    if (this.phase !== 'cutscene') return;
    const done = this.csOnDone;
    this.csKind = null;
    this.csOnDone = null;
    this.csSubtitle = '';
    this.csFade = 0;
    if (done) done();
  }

  private playIntroCutscene(): void {
    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    // Every camera stays strictly INSIDE the courtyard (z in -17.5..-10.5) or Main Hall (z in 2.6..6.8)
    this.playCutscene(
      'intro',
      [
        {
          // Shot 1: Low eerie glide inside the expanded rainy courtyard toward Amena at the Cursed Well
          dur: 3.1,
          p0: new THREE.Vector3(-5.8, 2.05, -16.2),
          p1: new THREE.Vector3(-1.8, 1.68, -18.0),
          l0: new THREE.Vector3(0, 1.48, -22.2),
          l1: new THREE.Vector3(0, 1.72, -23.2),
          fov0: 62,
          fov1: 52,
          roll0: -0.02,
          roll1: 0.015,
          amenaPos: [0, 0, -23.2],
          amenaYaw: 0, // +Z faces the courtyard camera
          amenaState: 'stalk',
          outdoor: true,
          lightIntensity: 16,
        },
        {
          // Shot 2: Fade-cut to the Grand Hallway looking far down the 28m corridor at Amena
          dur: 3.4,
          p0: new THREE.Vector3(0, 1.64, 10.6),
          p1: new THREE.Vector3(0, 1.58, 5.2),
          l0: new THREE.Vector3(0, 1.64, -3.2),
          l1: new THREE.Vector3(0, 1.74, -3.2),
          fov0: 60,
          fov1: 50,
          roll0: 0,
          roll1: 0,
          amenaPos: [0, 0, -3.2],
          amenaYaw: 0,
          amenaState: 'stalk',
          outdoor: false,
          lightIntensity: 20,
        },
      ],
      [
        { t0: 0.25, t1: 2.9, text: '1981 — Rumah Ibu. Ditinggal selama 20 tahun. Malam ini, loncengnya berbunyi kembali.' },
        { t0: 3.35, t1: 6.25, text: `Amena menunggu di dalam. Temukan ${RELICS.length} relik… menyembunyi ketika kau mendengar lonceng.` },
      ],
      () => this.beginPlay()
    );
  }

  private playCaughtCutscene(): void {
    // Keep camera safely upright near the floor, looking up at Amena standing in front of you
    const cx = this.scareCamPos.x;
    const cz = this.scareCamPos.z;
    const dx = this.scareDir.x;
    const dz = this.scareDir.z;
    const ax = cx + dx * 1.12;
    const az = cz + dz * 1.12;
    const faceCamYaw = Math.atan2(-dx, -dz);

    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.playCutscene(
      'caught',
      [
        {
          dur: 2.2,
          p0: new THREE.Vector3(cx, 0.55, cz),
          p1: new THREE.Vector3(cx - dx * 0.2, 0.42, cz - dz * 0.2),
          l0: new THREE.Vector3(ax, 1.68, az),
          l1: new THREE.Vector3(ax, 1.82, az),
          fov0: 64,
          fov1: 54,
          roll0: 0.16,
          roll1: 0.24,
          amenaPos: [ax, 0, az],
          amenaYaw: faceCamYaw,
          amenaState: 'chase',
          amenaTiltX: 0.1,
          outdoor: false,
          lightIntensity: 12,
        },
      ],
      [{ t0: 0.2, t1: 2.0, text: 'Jiwamu menjawab loncengnya.' }],
      () => {
        this.phase = 'gameover';
        this.emitHud();
      }
    );
    this.audio.playBell(0.65, 0, 2);
  }

  private playEscapeCutscene(): void {
    // Stay inside the open doorway threshold looking back down the hall — NEVER clips through the door!
    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.playCutscene(
      'escape',
      [
        {
          dur: 3.6,
          p0: new THREE.Vector3(0, 1.66, 9.2),
          p1: new THREE.Vector3(0, 1.68, 12.6),
          l0: new THREE.Vector3(0, 1.6, -3.5),
          l1: new THREE.Vector3(0, 1.66, -3.5),
          fov0: 62,
          fov1: 52,
          roll0: 0,
          roll1: 0,
          amenaPos: [0, 0, -3.5],
          amenaYaw: 0,
          amenaState: 'stalk',
          outdoor: false,
          lightIntensity: 18,
        },
      ],
      [{ t0: 0.3, t1: 3.35, text: 'Ikrar telah rusak. Lonceng reda… untuk sementara.' }],
      () => {
        this.phase = 'escaped';
        this.emitHud();
      }
    );
  }

  private updateCutscene(dt: number): void {
    this.csT += dt;
    if (this.csT >= this.csTotal) {
      const done = this.csOnDone;
      this.csKind = null;
      this.csOnDone = null;
      this.csSubtitle = '';
      this.csFade = 0;
      if (done) done();
      return;
    }

    // Locate current shot
    let acc = 0;
    let idx = 0;
    for (let i = 0; i < this.csShots.length; i++) {
      if (this.csT < acc + this.csShots[i].dur || i === this.csShots.length - 1) {
        idx = i;
        break;
      }
      acc += this.csShots[i].dur;
    }
    const shot = this.csShots[idx];
    const shotT = Math.max(0, this.csT - acc);
    const raw = Math.min(1, shotT / Math.max(0.001, shot.dur));
    const k = raw * raw * (3 - 2 * raw); // smoothstep

    // Smooth dip-to-black at shot boundaries (hides hard cuts cleanly)
    const fadeIn = Math.max(0, 1 - shotT / 0.38);
    const fadeOut = Math.max(0, 1 - (shot.dur - shotT) / 0.38);
    this.csFade = Math.max(fadeIn, fadeOut);

    if (idx !== this.csLastShot) {
      this.csLastShot = idx;
      if (this.csKind === 'intro' && idx === 1) {
        this.triggerLightning(true);
      }
    }

    this.camera.position.lerpVectors(shot.p0, shot.p1, k);
    this.csLook.lerpVectors(shot.l0, shot.l1, k);
    this.camera.lookAt(this.csLook);
    this.camera.rotation.z += shot.roll0 + (shot.roll1 - shot.roll0) * k;

    const fov = shot.fov0 + (shot.fov1 - shot.fov0) * k;
    if (Math.abs(this.camera.fov - fov) > 0.15) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    // Subtitles
    let sub = '';
    for (const s of this.csSubs) {
      if (this.csT >= s.t0 && this.csT < s.t1) {
        sub = s.text;
        break;
      }
    }
    this.csSubtitle = sub;

    // Position & animate Amena upright (never sideways into floor!)
    this.amena.root.position.set(shot.amenaPos[0], shot.amenaPos[1], shot.amenaPos[2]);
    this.amena.root.rotation.set(shot.amenaTiltX ?? 0, shot.amenaYaw, 0);
    if (this.csKind === 'intro' && idx === 0 && !this.csRangBell && shotT > 1.15) {
      this.csRangBell = true;
      this.audio.playBell(0.55, 0, 2);
    }
    const bellWave =
      this.csKind === 'intro' && idx === 0 && shotT > 1.15 && shotT < 2.4
        ? 0.72
        : this.csKind === 'caught'
        ? 0.55
        : 0;
    this.amena.update(dt, this.simTime, shot.amenaState, 0, bellWave, false);

    // Key light aimed cleanly at Amena so she always reads dramatically
    this.tmpVec.set(0.25, -0.1, -0.1).applyQuaternion(this.camera.quaternion);
    this.flashlight.position.copy(this.camera.position).add(this.tmpVec);
    this.flashlightTarget.position.set(shot.amenaPos[0], 1.55, shot.amenaPos[2]);
    this.flashlight.intensity = shot.lightIntensity ?? 12;

    const outdoor = Boolean(shot.outdoor);
    this.world.update(
      dt,
      this.simTime,
      this.amena.root.position.x,
      this.amena.root.position.z,
      this.lightning,
      true,
      this.stage,
      0,
      !outdoor
    );
    this.audio.update(dt, {
      active: false,
      isOutdoor: outdoor,
      danger: this.csKind === 'caught' ? 0.8 : 0.25,
      chasing: this.csKind === 'caught',
      hiding: false,
      px: this.camera.position.x,
      pz: this.camera.position.z,
      pYaw: this.yaw,
      gramoActive: false,
      gramoX: GRAMOPHONE_POS.x,
      gramoZ: GRAMOPHONE_POS.z,
      clockX: CLOCK_POS.x,
      clockZ: CLOCK_POS.z,
      time: this.simTime,
    });
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setMoveInput(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    this.yaw -= dx;
    this.pitch = Math.max(-1.18, Math.min(1.18, this.pitch - dy));
    if (this.hidingWardrobe) {
      const base = this.hidingWardrobe.yaw;
      let diff = ((this.yaw - base + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      diff = Math.max(-0.58, Math.min(0.58, diff));
      this.yaw = base + diff;
      this.pitch = Math.max(-0.32, Math.min(0.32, this.pitch));
    }
  }

  public toggleFlashlight(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.flashlightOn = !this.flashlightOn;
    this.audio.playClick(this.flashlightOn);
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing' || this.hidingWardrobe) return;
    this.crouching = !this.crouching;
    if (this.crouching) this.sprintToggle = false;
    this.emitHud();
  }

  public toggleSprint(): void {
    if (this.phase !== 'playing' || this.hidingWardrobe) return;
    this.sprintToggle = !this.sprintToggle;
    if (this.sprintToggle) this.crouching = false;
    this.emitHud();
  }

  public interact(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    if (this.hidingWardrobe) {
      const w = this.hidingWardrobe;
      this.hidingWardrobe = null;
      this.px = w.exitX;
      this.pz = w.exitZ;
      this.yaw = w.yaw;
      this.audio.playWoodCreak(0.24, 0);
      this.ai.notifyPlayerExitedWardrobe();
      this.emitHud();
      return;
    }

    const prompt = this.computePrompt();
    if (!prompt) return;

    if (prompt.kind === 'relic') {
      const id = prompt.id as RelicId;
      if (this.collected.has(id)) return;
      this.collected.add(id);
      this.world.setRelicCollected(id, true);
      this.audio.playRelicPickup();
      this.flickerBurst = 1.0;
      vibrate(70);

      const def = RELICS.find((r) => r.id === id)!;
      if (this.collected.size === 2) {
        this.world.setPortraitsCursed(true);
      }
      if (this.collected.size >= RELICS.length) {
        this.stage = 'well';
        this.triggerLightning(true);
        this.showToast(
          this.spectator
            ? `${this.botName} sudah memungut ${RELICS.length} relik — menuju Sumur!`
            : 'Seluruh relik sudah terkumpul! Lemparkan ke Sumur Halaman!',
          4.5
        );
      } else {
        this.showToast(
          this.spectator
            ? `${this.botName} memungut ${def.localName} (${this.collected.size}/${RELICS.length})`
            : `${def.localName} (${this.collected.size}/${RELICS.length}) — Amena mendengarnya...`,
          3.2
        );
      }
      this.world.setStageVisuals(this.stage, this.collected.size);
      this.ai.notifyRelicPicked(this.px, this.pz);
      this.emitHud();
    } else if (prompt.kind === 'hide') {
      const w = WARDROBES.find((wd) => wd.id === prompt.id);
      if (!w) return;
      this.ai.notifyPlayerEnteredWardrobe(w, this.px, this.pz);
      this.hidingWardrobe = w;
      this.crouching = false;
      this.sprintToggle = false;
      this.yaw = w.yaw;
      this.pitch = 0;
      this.audio.playWoodCreak(0.24, 0);
      vibrate(30);
      this.emitHud();
    } else if (prompt.kind === 'well') {
      this.wellSealed = true;
      this.stage = 'escape';
      this.world.setStageVisuals('escape', RELICS.length);
      this.audio.playWellSeal();
      this.triggerLightning(false);
      this.flickerBurst = 1.2;
      this.stamina = 1; // adrenaline surge for the thrilling final sprint!
      this.staminaExhausted = false;
      vibrate([120, 60, 160]);
      this.ai.notifyWellSealed(this.px, this.pz);
      this.showToast(
        this.spectator
          ? `${this.botName} menghancurkan ikrar — LARI, ${this.botName}, LARI!`
          : 'Ikrar terputus! LARI KE PINTU UTAMA!',
        4.8
      );
      this.emitHud();
    } else if (prompt.kind === 'well_locked') {
      this.audio.playWhisper(0.18, 0);
      this.showToast(
        `Bawa semua relik bertakut ke sini untuk menggugurkan ikrar Amena (${this.collected.size}/${RELICS.length}).`,
        3.0
      );
      this.emitHud();
    } else if (prompt.kind === 'door') {
      this.triggerEscape();
    } else if (prompt.kind === 'door_locked') {
      this.audio.playWoodCreak(0.16, 0);
      this.showToast(
        this.stage === 'well'
          ? 'Terkunci rantai — tutup Sumur Bertakut di halaman belakang!'
          : `Dikunci ${RELICS.length - this.collected.size} kunci bertakut. Cari reliknya dulu.`,
        2.8
      );
      this.emitHud();
    }
  }

  // ==================== SPECTATOR BOT ====================
  // A calm self-playing survivor: paths across the house, grabs relics, flees to
  // wardrobes when Amena hunts, seals the well, and escapes through the front door.
  private computeSpectatorInput(dt: number): { x: number; y: number; sprint: boolean } {
    this.botRepath = Math.max(0, this.botRepath - dt);
    this.botInteractCd = Math.max(0, this.botInteractCd - dt);

    const dxA = this.ai.x - this.px;
    const dzA = this.ai.z - this.pz;
    const distA = Math.hypot(dxA, dzA);

    // 1) While hiding: wait quietly (flashlight OFF) until Amena loses interest
    if (this.hidingWardrobe) {
      if (this.flashlightOn) this.flashlightOn = false;
      this.yaw = botLerpAngle(this.yaw, this.hidingWardrobe.yaw, dt * 3);
      this.pitch += (0 - this.pitch) * Math.min(1, dt * 4);
      const mustStay = this.ai.state !== 'patrol' || distA < 8;
      if (!mustStay && this.botInteractCd <= 0) {
        this.botInteractCd = 0.5;
        this.interact(); // slip back out of the wardrobe
        this.flashlightOn = true;
      }
      return { x: 0, y: 0, sprint: false };
    }

    // 2) Pick the current objective first (never flees during the final escape sprint).
    //    Flee decisions are hysteretic: commit once scared, release only when she's calm.
    const enterFlee =
      (this.ai.state === 'chase' && distA < 9) ||
      (this.ai.state === 'stalk' && distA < 8) ||
      (this.ai.state === 'investigate' && distA < 7) ||
      distA < 3.2;
    const exitFlee = this.ai.state === 'patrol' || distA > 12;
    if (!this.botFleeing && enterFlee) this.botFleeing = true;
    else if (this.botFleeing && exitFlee) this.botFleeing = false;

    const fleeingNow = this.botFleeing;
    let key = '';
    let tx = 0;
    let tz = 0;
    let sprint = false;

    if (this.stage !== 'escape' && fleeingNow) {
      let bestW = WARDROBES[0];
      let bd = Infinity;
      for (const w of WARDROBES) {
        const d = Math.hypot(w.exitX - this.px, w.exitZ - this.pz);
        if (d < bd) {
          bd = d;
          bestW = w;
        }
      }
      key = 'flee:' + bestW.id;
      tx = bestW.exitX;
      tz = bestW.exitZ;
      sprint = distA > 1.6;
    } else if (this.collected.size < RELICS.length) {
      let br: (typeof RELICS)[number] | null = null;
      let bd = Infinity;
      for (const r of RELICS) {
        if (this.collected.has(r.id)) continue;
        const d = Math.hypot(r.x - this.px, r.z - this.pz);
        if (d < bd) {
          bd = d;
          br = r;
        }
      }
      key = 'relic:' + br!.id;
      tx = br!.x;
      tz = br!.z;
      sprint = this.ai.state === 'chase' && distA < 9;
    } else if (this.stage === 'well') {
      key = 'well';
      tx = WELL_POS.x;
      tz = WELL_POS.z + 2.8;
      sprint = this.ai.state === 'chase' && distA < 9;
    } else {
      key = 'escape';
      tx = FRONT_DOOR_POS.x;
      tz = FRONT_DOOR_POS.z - 1.4;
      sprint = true;
    }

    // 4) (Re)build the navigation plan when the objective changes or goes stale
    if (
      key !== this.botTargetKey ||
      this.botRepath <= 0 ||
      this.botPlan.length === 0
    ) {
      this.botTargetKey = key;
      this.botRepath = 1.6;
      const start = findNearestNavNode(this.px, this.pz, true);
      const goal = findNearestNavNode(tx, tz, true);
      const path = findNavPath(start.id, goal.id);
      this.botPlan = path.map((n) => ({ x: n.x, z: n.z }));
      while (
        this.botPlan.length > 1 &&
        Math.hypot(this.botPlan[0].x - this.px, this.botPlan[0].z - this.pz) < 0.55
      ) {
        this.botPlan.shift();
      }
      this.botPlan.push({ x: tx, z: tz });
      this.botStuckTime = 0;
      this.botLastWpDist = Infinity;
    }

    // 3) Auto-use friendly prompts in reach. 'hide' only counts while fleeing
    //    so the bot doesn't duck into wardrobes on its way past them.
    const fleeing = key.startsWith('flee:');
    const prompt = this.computePrompt();
    if (this.botInteractCd <= 0 && prompt) {
      const friendly =
        prompt.kind === 'relic' ||
        prompt.kind === 'well' ||
        prompt.kind === 'door' ||
        (prompt.kind === 'hide' && fleeing);
      if (friendly) {
        this.botInteractCd = 0.45;
        this.interact();
        return { x: 0, y: 0, sprint: false };
      }
    }

    // 4) Follow the plan, with stuck detection & unblocking repath
    const wp = this.botPlan[0];
    if (!wp) {
      return { x: 0, y: 0, sprint: false };
    }
    const dx = wp.x - this.px;
    const dz = wp.z - this.pz;
    const wpDist = Math.hypot(dx, dz);

    if (Number.isFinite(this.botLastWpDist)) {
      const progress = this.botLastWpDist - wpDist;
      this.botStuckTime = progress < 0.004 ? this.botStuckTime + dt : 0;
    }
    this.botLastWpDist = wpDist;
    if (this.botStuckTime > 1.6) {
      this.botStuckTime = 0;
      this.botRepath = 0;
      this.botPlan = [];
      return { x: 0, y: 0, sprint: false };
    }
    if (wpDist < 0.55) {
      this.botPlan.shift();
      this.botLastWpDist = Infinity;
    }

    // 6) Smooth first-person steering toward the next waypoint
    const desired = Math.atan2(-dx, -dz);
    this.yaw = botLerpAngle(this.yaw, desired, dt * 6);
    this.pitch += (-0.05 - this.pitch) * Math.min(1, dt * 4);
    let diff = ((desired - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;

    const facing = Math.cos(diff);
    const fwd = facing > 0.1 ? Math.min(1, facing * 1.15) : 0.15; // slow while turning tight
    const strafe = Math.max(-0.55, Math.min(0.55, -Math.sin(diff) * 0.4));

    return { x: strafe, y: fwd, sprint };
  }

  private triggerJumpscare(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'jumpscare';
    this.jumpscareTimer = 0;
    this.exitPointerLockSafe();
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;

    // Position camera & Amena with zero wall obstruction
    if (this.hidingWardrobe) {
      const w = this.hidingWardrobe;
      this.hidingWardrobe = null;
      this.scareCamPos.set(w.exitX, 1.62, w.exitZ);
      this.scareDir.set(w.facingX, 0, w.facingZ).normalize();
    } else {
      const dx = this.ai.x - this.px;
      const dz = this.ai.z - this.pz;
      const len = Math.hypot(dx, dz);
      if (len > 0.05) {
        this.scareDir.set(dx / len, 0, dz / len);
      } else {
        this.scareDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      }
      this.scareCamPos.set(this.px, 1.62, this.pz);
    }

    this.amena.setVisible(true);
    this.amena.setOpacity(1);
    this.audio.playJumpscare();
    vibrate([180, 40, 220, 40, 300]);
    this.emitHud();
  }

  private triggerEscape(): void {
    this.exitPointerLockSafe();
    this.audio.playEscape();
    vibrate([60, 80, 120]);
    if (this.bestTimeSec === null || this.elapsedSec < this.bestTimeSec) {
      this.bestTimeSec = Math.round(this.elapsedSec);
      try {
        localStorage.setItem(BEST_TIME_KEY, String(this.bestTimeSec));
      } catch {
        // ignore
      }
    }
    // Roll the escape cinematic, then the victory screen
    this.playEscapeCutscene();
  }

  private computePrompt(): InteractPrompt | null {
    if (this.hidingWardrobe) {
      return {
        kind: 'exit_hide',
        id: this.hidingWardrobe.id,
        label: 'KELUAR LEMARI',
        keyHint: 'E',
      };
    }

    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const facing = (tx: number, tz: number, dist: number, minDot = 0.3) => {
      if (dist < 1.55) return true;
      return ((tx - this.px) * fx + (tz - this.pz) * fz) / Math.max(0.001, dist) > minDot;
    };

    // 1. Relics
    for (const r of RELICS) {
      if (this.collected.has(r.id)) continue;
      const d = Math.hypot(r.x - this.px, r.z - this.pz);
      if (d < 2.35 && facing(r.x, r.z, d, 0.25)) {
        return {
          kind: 'relic',
          id: r.id,
          label: `AMBIL ${r.localName.toUpperCase()}`,
          keyHint: 'E',
        };
      }
    }

    // 2. Cursed Well
    if (this.stage !== 'escape') {
      const wd = Math.hypot(WELL_POS.x - this.px, WELL_POS.z - this.pz);
      if (wd < 2.95 && facing(WELL_POS.x, WELL_POS.z, wd, 0.2)) {
        if (this.stage === 'well') {
          return {
            kind: 'well',
            id: 'well',
            label: 'TUTUP SUMUR',
            sublabel: 'Lepaskan semua relik bertakut',
            keyHint: 'E',
          };
        }
        return {
          kind: 'well_locked',
          id: 'well',
          label: 'SUMUR BERTTAKUT',
          sublabel: `${this.collected.size}/${RELICS.length} Relik`,
          keyHint: 'E',
        };
      }
    }

    // 3. Front Door
    const dd = Math.hypot(FRONT_DOOR_POS.x - this.px, FRONT_DOOR_POS.z - this.pz);
    if (dd < 2.4 && facing(FRONT_DOOR_POS.x, FRONT_DOOR_POS.z, dd, 0.2)) {
      if (this.stage === 'escape') {
        return {
          kind: 'door',
          id: 'frontdoor',
          label: 'KELUAR RUMAH',
          sublabel: 'Buka Pintu Utama',
          keyHint: 'E',
        };
      }
      return {
        kind: 'door_locked',
        id: 'frontdoor',
        label: 'PINTU TERKUNCI',
        sublabel: this.stage === 'well' ? 'Tutup Sumur dulu' : `${this.collected.size}/${RELICS.length} Relik`,
        keyHint: 'E',
      };
    }

    // 4. Hiding Wardrobes
    for (const w of WARDROBES) {
      const d = Math.hypot(w.exitX - this.px, w.exitZ - this.pz);
      const dw = Math.hypot(w.x - this.px, w.z - this.pz);
      if (d < 1.85 && dw < 2.35 && facing(w.x, w.z, dw, 0.15)) {
        return {
          kind: 'hide',
          id: w.id,
          label: 'SEMBUNYI',
          sublabel: w.outdoor ? 'Gudang Kayu' : 'Lemari',
          keyHint: 'E',
        };
      }
    }

    return null;
  }

  // ==================== EVENTS ====================
  private requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      const res = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Fallback click-drag look remains active
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    if (this.phase !== 'jumpscare') {
      this.camera.fov = this.computeBaseFov(w, h);
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    if (e.repeat) return;

    if (this.phase === 'cutscene') {
      // Any of these skips the cinematic
      if (code === 'Escape' || code === 'KeyE' || code === 'Space' || code === 'Enter') {
        this.skipCutscene();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      // While spectating, Esc/P simply leaves spectator mode back to the title
      if (this.spectator && (this.phase === 'playing' || this.phase === 'paused')) {
        this.returnToTitle();
        return;
      }
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    } else if (this.spectator && this.phase === 'playing') {
      // The bot plays itself — ignore gameplay keys entirely
      return;
    } else if (code === 'KeyF') {
      this.toggleFlashlight();
    } else if (code === 'KeyC' || code === 'ControlLeft') {
      this.toggleCrouch();
    } else if (code === 'KeyE' || code === 'Space') {
      if (this.phase === 'playing') this.interact();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.spectator || e.button !== 0) return;
    this.audio.unlock();
    if (!this.pointerLocked && !this.isMobile) {
      this.requestPointerLockSafe();
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX * 0.0024, e.movementY * 0.0022);
    } else if (this.mouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.addLookDelta(dx * 0.0042, dy * 0.0038);
    }
  };

  private onMouseUp = (): void => {
    this.mouseDragging = false;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.mouseDragging = false;
    this.joyX = 0;
    this.joyY = 0;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
  }

  // ==================== MAIN LOOP ====================
  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.phase === 'paused') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.simTime += dt;
    this.amena.setGaze(this.camera.position);

    // Ambient lightning & delayed rolling thunder
    this.lightning = Math.max(0, this.lightning - dt * 2.8);
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = this.phase === 'title' ? 5.5 + Math.random() * 4 : 13 + Math.random() * 11;
      this.triggerLightning(this.phase === 'playing');
    }
    if (this.thunderPending >= 0) {
      this.thunderPending -= dt;
      if (this.thunderPending < 0) {
        this.audio.playThunder(0.75);
      }
    }
    this.flickerBurst = Math.max(0, this.flickerBurst - dt * 0.9);

    if (this.phase === 'title') {
      this.updateTitle(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else if (this.phase === 'jumpscare') {
      this.updateJumpscare(dt);
    } else if (this.phase === 'cutscene') {
      this.updateCutscene(dt);
    } else {
      // gameover / escaped: subtle atmospheric drift
      this.world.update(dt, this.simTime, 99, 99, this.lightning, false, this.stage, 0);
      this.audio.update(dt, {
        active: false,
        isOutdoor: this.phase === 'escaped',
        danger: 0,
        chasing: false,
        hiding: false,
        px: this.px,
        pz: this.pz,
        pYaw: this.yaw,
        gramoActive: false,
        gramoX: GRAMOPHONE_POS.x,
        gramoZ: GRAMOPHONE_POS.z,
        clockX: CLOCK_POS.x,
        clockZ: CLOCK_POS.z,
        time: this.simTime,
      });
    }

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= (this.isMobile ? 0.085 : 0.05)) {
      this.hudTimer = 0;
      this.emitHud();
    }
  };

  private updateTitle(dt: number): void {
    const t = this.simTime;
    // Breathing, haunting dolly-sway down the  symmetrical 1980s colonial hallway
    this.camera.position.set(
      Math.sin(t * 0.35) * 0.24,
      1.62 + Math.sin(t * 0.7) * 0.028,
      5.2 + Math.cos(t * 0.25) * 0.42
    );
    this.camera.rotation.set(
      -0.02 + Math.sin(t * 0.4) * 0.012,
      Math.sin(t * 0.28) * 0.038,
      Math.sin(t * 0.3) * 0.008
    );

    this.tmpVec.set(0.16, -0.14, -0.1);
    this.flashlight.position.copy(this.camera.position).add(this.tmpVec);
    this.flashlightTarget.position.set(Math.sin(t * 0.45) * 0.5, 1.35, -3.2);
    this.flashlight.intensity = 13.5 + Math.sin(t * 6.5) * 1.4;

    // Amena stands eerily far down the grand hallway
    this.amena.root.position.set(0, 0, -3.2);
    this.amena.root.rotation.set(0, 0, 0);
    this.amena.auraLight.intensity = 1.7 + this.lightning * 2.8;
    this.amena.update(dt, t, 'stalk', 0, Math.sin(t * 0.9) > 0.9 ? 0.65 : 0, false);

    this.world.update(dt, t, 0, -3.2, this.lightning, true, 'relics', 0, false);
    this.audio.update(dt, {
      active: false,
      isOutdoor: false,
      danger: 0.25,
      chasing: false,
      hiding: false,
      px: 0,
      pz: 5.8,
      pYaw: 0,
      gramoActive: false,
      gramoX: GRAMOPHONE_POS.x,
      gramoZ: GRAMOPHONE_POS.z,
      clockX: CLOCK_POS.x,
      clockZ: CLOCK_POS.z,
      time: t,
    });
  }

  private updatePlaying(dt: number): void {
    this.elapsedSec += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    // Age bell-ring visual cues
    for (let i = this.bellCues.length - 1; i >= 0; i--) {
      this.bellCues[i].t += dt;
      if (this.bellCues[i].t >= this.bellCues[i].dur) {
        this.bellCues.splice(i, 1);
      }
    }

    // Gather movement input (bot in spectator mode, keyboard + joystick for humans)
    let inRight = this.joyX;
    let inFwd = -this.joyY; // joystick up = negative Y => forward +1
    let botSprint = false;
    if (this.spectator) {
      const bot = this.computeSpectatorInput(dt);
      inRight = bot.x;
      inFwd = bot.y;
      botSprint = bot.sprint;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inFwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inFwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inRight -= 1;
    }

    const mag = Math.hypot(inRight, inFwd);
    if (mag > 1) {
      inRight /= mag;
      inFwd /= mag;
    }

    const moving = !this.hidingWardrobe && mag > 0.08;
    const wantSprint =
      moving &&
      !this.crouching &&
      (this.spectator
        ? botSprint
        : this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintToggle);
    const sprinting = wantSprint && !this.staminaExhausted && this.stamina > 0.02;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 0.22);
      if (this.stamina <= 0.01) {
        this.staminaExhausted = true;
        this.sprintToggle = false;
      }
    } else {
      const regen = moving ? 0.14 : 0.25;
      this.stamina = Math.min(1, this.stamina + dt * regen);
      if (this.staminaExhausted && this.stamina > 0.28) {
        this.staminaExhausted = false;
      }
    }

    const room = getRoomAt(this.px, this.pz);
    const isOutdoor = Boolean(room.outdoor);

    if (this.hidingWardrobe) {
      const w = this.hidingWardrobe;
      this.py = THREE.MathUtils.lerp(this.py, 1.5, dt * 8);
      this.camera.position.set(
        w.peekX,
        this.py + Math.sin(this.simTime * (2.2 + this.danger * 4)) * 0.008,
        w.peekZ
      );
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    } else {
      const baseSpeed = this.crouching ? 1.7 : sprinting ? 4.75 : 3.0;
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);

      if (moving) {
        const vx = (fx * inFwd + rx * inRight) * baseSpeed;
        const vz = (fz * inFwd + rz * inRight) * baseSpeed;
        const res = resolveCircleCollisions(this.px + vx * dt, this.pz + vz * dt, 0.37);
        const moved = Math.hypot(res.x - this.px, res.z - this.pz);
        this.px = res.x;
        this.pz = res.z;

        this.bobPhase += dt * (sprinting ? 12.5 : this.crouching ? 5.5 : 8.2) * Math.min(1, mag);
        this.stepAccum += moved;
        const stride = sprinting ? 1.95 : this.crouching ? 1.35 : 1.65;
        if (this.stepAccum >= stride) {
          this.stepAccum = 0;
          this.audio.playFootstep(isOutdoor, sprinting, this.crouching);
        }
      }

      const targetY = this.crouching ? 1.05 : 1.64;
      this.py = THREE.MathUtils.lerp(this.py, targetY, dt * 10);
      const bobY = moving
        ? Math.sin(this.bobPhase) * (sprinting ? 0.055 : this.crouching ? 0.02 : 0.032)
        : Math.sin(this.simTime * 1.5) * 0.008;
      const bobRoll = moving ? Math.cos(this.bobPhase * 0.5) * (sprinting ? 0.014 : 0.006) : 0;
      const fearShake =
        this.danger > 0.65 ? (this.danger - 0.65) * 0.012 * Math.sin(this.simTime * 38) : 0;

      this.camera.position.set(this.px, this.py + bobY, this.pz);
      this.camera.rotation.set(this.pitch + fearShake, this.yaw, bobRoll + fearShake);
    }

    // Update Amena AI
    this.ai.update(dt, {
      x: this.px,
      z: this.pz,
      flashlightOn: this.flashlightOn,
      crouching: this.crouching,
      sprinting,
      moving,
      hidingWardrobe: this.hidingWardrobe,
      relicCount: this.collected.size,
      stage: this.stage,
    });

    if (this.phase !== 'playing') return; // caught this frame!

    this.amena.setVisible(this.ai.visible);
    this.amena.setOpacity(this.ai.opacity);
    this.amena.root.position.set(this.ai.x, 0, this.ai.z);
    this.amena.root.rotation.set(0, this.ai.yaw, 0);
    this.amena.update(dt, this.simTime, this.ai.state, this.ai.speed, this.ai.bellShake, false);

    // Compute danger / fear intensity (0..1)
    const amenaDist = Math.hypot(this.ai.x - this.px, this.ai.z - this.pz);
    const prox = this.ai.state === 'intro' ? 0.25 : Math.max(0, 1 - amenaDist / 13.5);
    const targetDanger =
      this.ai.state === 'chase'
        ? Math.max(0.75, prox)
        : this.ai.state === 'stalk'
        ? Math.max(0.6, prox)
        : prox * 0.85;
    this.danger = THREE.MathUtils.lerp(this.danger, targetDanger, dt * 4);

    // Smooth-lagged flashlight with eerie proximity flicker
    const smooth = 1 - Math.exp(-dt * 16);
    let dyaw = ((this.yaw - this.flashYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.flashYaw += dyaw * smooth;
    this.flashPitch += (this.pitch - this.flashPitch) * smooth;

    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    this.flashlight.position.set(
      this.camera.position.x + rightX * 0.16,
      this.camera.position.y - 0.12,
      this.camera.position.z + rightZ * 0.16
    );
    const cp = Math.cos(this.flashPitch);
    this.flashlightTarget.position.set(
      this.flashlight.position.x - Math.sin(this.flashYaw) * cp * 8,
      this.flashlight.position.y + Math.sin(this.flashPitch) * 8,
      this.flashlight.position.z - Math.cos(this.flashYaw) * cp * 8
    );

    if (this.flashlightOn) {
      let fi = 22;
      if (amenaDist < 8.2 && this.ai.state !== 'intro') {
        const g = Math.sin(this.simTime * 33) * Math.cos(this.simTime * 19);
        if (g < -0.35) fi *= 0.22;
      }
      if (this.flickerBurst > 0.2 && Math.sin(this.simTime * 41) < -0.2) {
        fi *= 0.15;
      }
      this.flashlight.intensity = fi;
    } else {
      this.flashlight.intensity = 0;
    }

    // World & audio updates
    const gramoActive = !this.collected.has('vinyl');
    // Rain ALWAYS falls live so every courtyard view & gallery window shows pouring storm streaks
    this.world.update(
      dt,
      this.simTime,
      this.ai.x,
      this.ai.z,
      this.lightning,
      gramoActive,
      this.stage,
      this.flickerBurst,
      false
    );

    this.audio.update(dt, {
      active: true,
      isOutdoor,
      danger: this.danger,
      chasing: this.ai.state === 'chase',
      hiding: this.hidingWardrobe !== null,
      px: this.px,
      pz: this.pz,
      pYaw: this.yaw,
      gramoActive,
      gramoX: GRAMOPHONE_POS.x,
      gramoZ: GRAMOPHONE_POS.z,
      clockX: CLOCK_POS.x,
      clockZ: CLOCK_POS.z,
      time: this.simTime,
    });

    this.currentPrompt = this.computePrompt();
  }

  private updateJumpscare(dt: number): void {
    const dur = 1.55;
    this.jumpscareTimer += dt;
    const p = Math.min(1, this.jumpscareTimer / dur);

    // 3-beat choreography: snap lunge (0..0.12) -> face-fill shriek (0.12..0.76) -> grab yank (0.76..1)
    let lunge: number;
    if (p < 0.12) {
      const e = p / 0.12;
      lunge = 1.48 - e * e * 0.62; // whips down to 0.86m fast (face ~0.62m from lens)
    } else if (p < 0.76) {
      lunge = 0.86 + Math.sin(this.simTime * 48) * 0.035;
    } else {
      const g = (p - 0.76) / 0.24;
      lunge = 0.86 - g * 0.18; // lunges close (0.68m root, ~0.44m face — zero nose clipping!)
    }

    this.amena.root.position.set(
      this.scareCamPos.x + this.scareDir.x * lunge,
      -0.38, // aligns skull center (~2.04m with body 1.12x scale) dead-on at eye level 1.64m
      this.scareCamPos.z + this.scareDir.z * lunge
    );
    this.amena.root.rotation.set(0, Math.atan2(-this.scareDir.x, -this.scareDir.z), 0);
    this.amena.update(dt, this.simTime, 'chase', 0, 1, true, p);
    this.amena.root.updateMatrixWorld(true);

    this.amena.head.getWorldPosition(this.tmpVec);

    const yank = p > 0.76 ? ((p - 0.76) / 0.24) * 0.35 : 0;
    const jx = (Math.random() - 0.5) * 0.055;
    const jy = (Math.random() - 0.5) * 0.055 - yank * 0.6;
    this.camera.position.set(this.scareCamPos.x + jx, 1.64 + jy, this.scareCamPos.z);
    this.camera.lookAt(
      this.tmpVec.x,
      this.tmpVec.y + 0.04 + (Math.random() - 0.5) * 0.035,
      this.tmpVec.z
    );
    this.camera.rotation.z += (Math.random() - 0.5) * 0.18 + yank * 0.65;

    const targetFov = 54 + Math.sin(this.simTime * 50) * 6 - yank * 12;
    if (Math.abs(this.camera.fov - targetFov) > 0.8) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Dim cool rim flash from camera side so every detail of her screaming face pops!
    this.flashlight.position.set(this.scareCamPos.x, 1.25, this.scareCamPos.z);
    this.flashlightTarget.position.copy(this.tmpVec);
    this.flashlight.intensity = Math.sin(this.simTime * 56) > 0.2 ? 18 : 0;

    if (this.jumpscareTimer >= dur) {
      this.amena.auraLight.intensity = 0;
      this.flashlight.intensity = 0;
      this.playCaughtCutscene();
    }
  }

  private emitHud(): void {
    const room = getRoomAt(this.px, this.pz);
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    const cues: BellCue[] = this.bellCues.map((c) => {
      const dx = c.x - this.px;
      const dz = c.z - this.pz;
      const fwdDot = dx * fx + dz * fz;
      const rightDot = dx * rx + dz * rz;
      return {
        id: c.id,
        x: c.x,
        z: c.z,
        angle: Math.atan2(rightDot, fwdDot),
        strength: c.strength,
        age: Math.min(1, c.t / c.dur),
      };
    });

    this.onHud({
      phase: this.phase,
      difficulty: this.difficulty,
      stage: this.stage,
      collectedRelics: Array.from(this.collected),
      totalRelics: RELICS.length,
      wellSealed: this.wellSealed,
      roomName: room.name,
      roomLocal: room.localName,
      stamina: this.stamina,
      sprinting:
        this.sprintToggle || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      crouching: this.crouching,
      flashlightOn: this.flashlightOn,
      hiding: this.hidingWardrobe !== null,
      hideLightWarning: this.ai.hideLightWarning,
      danger: this.danger,
      amenaState: this.ai.state,
      prompt: this.phase === 'playing' ? this.currentPrompt : null,
      toast: this.phase === 'playing' ? this.toast : null,
      toastId: this.toastId,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      bellCues: cues,
      muted: this.audio.isMuted(),
      pointerLocked: this.pointerLocked,
      elapsedSec: this.elapsedSec,
      jumpscareProgress: Math.min(1, this.jumpscareTimer / 1.45),
      lightningFlash: this.lightning,
      isOutdoor: Boolean(room.outdoor),
      bestTimeSec: this.bestTimeSec,
      spectator: this.spectator,
      botName: this.botName,
      cutsceneKind: this.csKind,
      cutsceneSubtitle: this.csSubtitle,
      cutsceneFade: this.phase === 'cutscene' ? this.csFade : 0,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.exitPointerLockSafe();
    this.audio.dispose();
    this.tex.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
