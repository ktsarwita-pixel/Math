import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bot,
  Eye,
  Headphones,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Minimap } from './components/Minimap';
import { TouchControls } from './components/TouchControls';
import { HorrorGameEngine } from './game/engine';
import { RELICS } from './game/mapData';
import type { HudSnapshot } from './game/types';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 900
  );
}

const DIFFICULTY_LABEL = { normal: 'Normal', nightmare: 'Malam Keji' } as const;

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  difficulty: 'normal',
  stage: 'relics',
  collectedRelics: [],
  totalRelics: RELICS.length,
  wellSealed: false,
  roomName: 'Main Hall',
  roomLocal: 'Lorong Utama',
  stamina: 1,
  sprinting: false,
  crouching: false,
  flashlightOn: true,
  hiding: false,
  hideLightWarning: false,
  danger: 0,
  amenaState: 'intro',
  prompt: null,
  toast: null,
  toastId: 0,
  playerX: 0,
  playerZ: 7.4,
  playerYaw: 0,
  bellCues: [],
  muted: false,
  pointerLocked: false,
  elapsedSec: 0,
  jumpscareProgress: 0,
  lightningFlash: 0,
  isOutdoor: false,
  bestTimeSec: null,
  spectator: false,
  botName: 'Sinta',
  cutsceneKind: null,
  cutsceneSubtitle: '',
  cutsceneFade: 0,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouch, setShowTouch] = useState<boolean>(() => detectTouchDevice());
  const [showMap, setShowMap] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    try {
      const engine = new HorrorGameEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Tidak dapat menginisialisasi renderer 3D WebGL.'
      );
      return undefined;
    }
  }, []);

  // Auto-enable touch controls if user touches the screen or resizes narrow
  useEffect(() => {
    const onFirstTouch = () => setShowTouch(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) setShowMap((v) => !v);
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const isPlaying = hud.phase === 'playing';
  const isJumpscare = hud.phase === 'jumpscare';
  const dangerPulse = isPlaying ? hud.danger : 0;
  const redAlpha = isJumpscare
    ? 0.55 + Math.sin(hud.jumpscareProgress * 45) * 0.2
    : Math.max(0, (dangerPulse - 0.18) * 0.62);

  const iconBtn =
    'w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-[#d6be92]/35 bg-black/72 text-[#e6d8be] flex items-center justify-center hover:border-[#f0c874]/70 hover:text-white active:scale-95 transition cursor-pointer';

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-[#06080b] game-touch-lock ${
        isJumpscare ? 'scare-shake' : ''
      }`}
    >
      {/* Full-viewport live 3D WebGL canvas */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {webglError && (
        <div className="fixed inset-0 z-50 bg-[#06080b] flex flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-2xl tracking-[0.2em] text-[#e6d8be] mb-2">
            AMENA
          </h1>
          <p className="text-sm text-[#b8ab96] max-w-sm">{webglError}</p>
        </div>
      )}

      {/* Wardrobe louvered teak slats when hiding */}
      {isPlaying && hud.hiding && (
        <div className="fixed inset-0 z-10 pointer-events-none wardrobe-slats" />
      )}

      {/* Cinematic 1980s vignette + fear crimson pulse */}
      <div
        className="fixed inset-0 z-10 pointer-events-none transition-opacity duration-150"
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) ${
            isPlaying ? Math.round(48 - dangerPulse * 18) : 44
          }%, rgba(${redAlpha > 0.05 ? '72, 8, 8' : '4, 6, 9'}, ${
            isPlaying ? 0.58 + dangerPulse * 0.34 : 0.72
          }) 100%)`,
        }}
      />

      {/* Subtle lightning wash */}
      {hud.lightningFlash > 0.08 && (
        <div
          className="fixed inset-0 z-10 pointer-events-none bg-[#cfe6ff]"
          style={{ opacity: hud.lightningFlash * (hud.isOutdoor ? 0.24 : 0.1) }}
        />
      )}

      {/* Subtle 35mm film grain */}
      <div className="fixed -inset-4 z-10 pointer-events-none film-grain opacity-30" />

      {/* Jumpscare impact white-flash, blood-vignette strobe & blackout grab tail */}
      {isJumpscare && (
        <div
          className="fixed inset-0 z-40 pointer-events-none"
          style={{
            background:
              hud.jumpscareProgress < 0.08
                ? `rgba(255, 240, 236, ${(1 - hud.jumpscareProgress / 0.08) * 0.85})`
                : hud.jumpscareProgress > 0.78
                ? `rgba(2, 0, 0, ${Math.min(1, (hud.jumpscareProgress - 0.78) / 0.2)})`
                : `radial-gradient(circle, rgba(255,20,10,0.12) 22%, rgba(120,0,0,${
                    0.5 + Math.sin(hud.jumpscareProgress * 72) * 0.28
                  }) 100%)`,
            boxShadow:
              hud.jumpscareProgress >= 0.08 && hud.jumpscareProgress <= 0.78
                ? 'inset 10px 0 36px rgba(255,20,20,0.35), inset -10px 0 36px rgba(120,235,255,0.22)'
                : undefined,
          }}
        />
      )}

      {/* ==================== CINEMATIC CUTSCENE OVERLAY ==================== */}
      {hud.phase === 'cutscene' && hud.cutsceneKind && (
        <div className="fixed inset-0 z-40 pointer-events-none">
          {/* Dip-to-black transition between camera shots */}
          {hud.cutsceneFade > 0.01 && (
            <div
              className="fixed inset-0 bg-black"
              style={{ opacity: Math.min(1, hud.cutsceneFade) }}
            />
          )}

          {/* Letterbox bars */}
          <div className="letterbox-bar absolute top-0 left-0 right-0 bg-black" />
          <div className="letterbox-bar absolute bottom-0 left-0 right-0 bg-black" />

          {/* Subtitle */}
          {hud.cutsceneSubtitle && (
            <div className="absolute bottom-[13.5vh] left-1/2 -translate-x-1/2 w-full max-w-2xl px-6 text-center">
              <p
                key={hud.cutsceneSubtitle}
                className="fade-in-slow inline-block italic text-sm sm:text-lg text-[#efe4cd] tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
              >
                {hud.cutsceneSubtitle}
              </p>
            </div>
          )}

          {/* Cinematic title chip (intro only) */}
          {hud.cutsceneKind === 'intro' && (
            <div className="absolute top-[13vh] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
              <span className="font-display text-[9px] sm:text-[10px] tracking-[0.5em] pl-[0.5em] text-[#c94a3c] uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                Pengabdi Setan
              </span>
              <span className="font-display text-xl sm:text-3xl font-black tracking-[0.3em] pl-[0.3em] text-[#efe5d2]/90 title-flicker">
                AMENA
              </span>
            </div>
          )}

          {/* Skip */}
          <div className="absolute top-[12.5vh] right-4 sm:right-6 pointer-events-auto">
            <button
              type="button"
              onClick={() => engineRef.current?.skipCutscene()}
              className="px-3 py-1.5 rounded-sm border border-[#d6be92]/35 bg-black/60 text-[#d9ccb4]/85 hover:text-white hover:border-[#f0c874]/70 font-display text-[10px] tracking-[0.25em] uppercase active:scale-95 transition cursor-pointer"
            >
              Lewati ▸ <span className="opacity-55 normal-case tracking-normal">E</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TITLE SCREEN (LIVE 3D HALLWAY) ==================== */}
      {hud.phase === 'title' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between items-center safe-top safe-bottom safe-left safe-right pointer-events-none">
          {/* Top-right mute button */}
          <div className="w-full flex justify-end pt-1 pr-1">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className={`${iconBtn} pointer-events-auto`}
              aria-label={hud.muted ? 'Aktifkan audio' : 'Bisukan audio'}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Upper-band title (leaves center corridor open so Amena is clearly framed!) */}
          <div className="flex flex-col items-center text-center -mt-6 sm:-mt-8 px-4 fade-in-slow">
            <p className="font-display text-[10px] sm:text-xs tracking-[0.48em] text-[#c94a3c] uppercase mb-1 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              Pengabdi Setan
            </p>
            <h1 className="font-display title-flicker text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-[0.22em] text-[#efe5d2] pl-[0.22em] leading-none">
              AMENA
            </h1>
            <div className="mt-2 flex items-center gap-3">
              <span className="h-px w-10 sm:w-14 bg-gradient-to-r from-transparent to-[#c69d58]/70" />
              <span className="font-display text-[10px] tracking-[0.35em] text-[#cbb68e]/85">
                1981
              </span>
              <span className="h-px w-10 sm:w-14 bg-gradient-to-l from-transparent to-[#c69d58]/70" />
            </div>
          </div>

          {/* Flexible spacer keeping Amena's silhouette in the middle unobstructed */}
          <div className="flex-1 min-h-2" />

          {/* Lower-band CTA */}
          <div className="flex flex-col items-center gap-2.5 sm:gap-3.5 pb-2 sm:pb-6 px-4 pointer-events-auto fade-in-slow">
            <p className="italic text-sm sm:text-base text-[#ddd0ba]/90 tracking-wide drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] text-center">
              Saat lonceng berbunyi, jangan menoleh.
            </p>

            {/* Difficulty selector */}
            <div className="flex items-center gap-1 p-0.5 rounded-full border border-[#c8ad7c]/35 bg-black/72">
              {(['normal', 'nightmare'] as const).map((d) => {
                const active = hud.difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => engineRef.current?.setDifficulty(d)}
                    className={`px-3.5 py-1 rounded-full font-display text-[10px] tracking-[0.22em] uppercase transition cursor-pointer ${
                      active
                        ? d === 'nightmare'
                          ? 'bg-[#6e1a14]/90 text-[#ffe6e2] border border-[#d64a3e]/60'
                          : 'bg-[#46341c]/90 text-[#fff0cf] border border-[#d8b268]/60'
                        : 'text-[#b5a790]/75 hover:text-[#e8dcc6]'
                    }`}
                  >
                    {DIFFICULTY_LABEL[d]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startGame(hud.difficulty)}
              className="group relative px-10 py-3.5 rounded-sm border border-[#d8b16a]/75 bg-gradient-to-b from-[#3d1713]/90 to-[#1b0a08]/95 text-[#f7ebd4] font-display text-sm sm:text-base font-bold tracking-[0.28em] pl-[calc(2.5rem+0.28em)] uppercase shadow-[0_0_32px_rgba(145,28,20,0.5),0_8px_24px_rgba(0,0,0,0.85)] hover:border-[#f5d28b] hover:from-[#541e18] active:scale-97 transition cursor-pointer"
            >
              Masuk Rumah
            </button>

            {/* Calm spectator mode: watch a bot survivor — no inputs, just breathe */}
            <button
              type="button"
              onClick={() => engineRef.current?.startSpectator()}
              className="flex items-center gap-2 px-5 py-2 rounded-full border border-[#8fd4b8]/40 bg-black/72 text-[#bfe8d2] hover:border-[#a9ecc9]/70 hover:text-[#e2ffef] active:scale-97 transition cursor-pointer"
              title="Lihat bot bertahan bermain sendiri — untuk pengalaman horor yang lebih tenang"
            >
              <Bot className="w-4 h-4" />
              <span className="font-display text-[10px] sm:text-[11px] tracking-[0.24em] uppercase font-semibold">
                Saksikan Bot Bertahan
              </span>
            </button>
            <p className="text-[10px] italic text-[#bfb29b]/60 -mt-1">
              Gugup? Saksikan Sinta bertahan dalam mode otomatis — tanpa tombol, tanpa tekanan.
            </p>

            <div className="flex items-center gap-1.5 text-[11px] tracking-[0.14em] uppercase text-[#bfb29b]/70">
              <Headphones className="w-3.5 h-3.5" />
              <span>Headphone Disarankan</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ACTIVE GAMEPLAY HUD ==================== */}
      {isPlaying && (
        <>
          {/* Mobile Multi-Touch Controls (hidden while spectating — the bot plays!) */}
          {showTouch && !hud.spectator && (
            <TouchControls
              onMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
              onLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
              onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
              onToggleCrouch={() => engineRef.current?.toggleCrouch()}
              onToggleSprint={() => engineRef.current?.toggleSprint()}
              onInteract={() => engineRef.current?.interact()}
              flashlightOn={hud.flashlightOn}
              crouching={hud.crouching}
              sprinting={hud.sprinting}
              hiding={hud.hiding}
              hideLightWarning={hud.hideLightWarning}
              prompt={hud.prompt}
            />
          )}

          {/* Top HUD bar */}
          <div className="fixed top-0 left-0 right-0 z-30 flex items-start justify-between safe-top safe-left safe-right pointer-events-none">
            {/* Top-left: Objective, Relic Pips, Room & Stamina */}
            <div className="flex flex-col gap-1.5 max-w-[52vw] sm:max-w-[58vw]">
              <div className="px-3 py-2 rounded-md border border-[#c8ad7c]/35 bg-black/72">
                {hud.spectator && (
                  <div className="flex items-center gap-1.5 mb-1 pb-1 border-b border-[#ff8a76]/25">
                    <Eye className="w-3.5 h-3.5 text-[#ff9d88] shrink-0" />
                    <span className="font-display text-[9px] sm:text-[10px] tracking-[0.25em] text-[#ffc9bd] uppercase truncate">
                      Menonton · {hud.botName}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ff5a3c] animate-pulse shrink-0" />
                  </div>
                )}
                {hud.stage === 'relics' && (
                  <div className="flex items-center gap-2.5">
                    <span className="font-display text-[10px] sm:text-[11px] tracking-[0.22em] text-[#e8d9bc] uppercase">
                      Relik
                    </span>
                    <div className="flex items-center gap-1.5">
                      {RELICS.map((r) => {
                        const got = hud.collectedRelics.includes(r.id);
                        return (
                          <span
                            key={r.id}
                            className={`w-2.5 h-2.5 rotate-45 border transition-all duration-300 ${
                              got
                                ? 'bg-[#f4c056] border-[#fff0c4] shadow-[0_0_8px_rgba(244,192,86,0.9)]'
                                : 'bg-transparent border-[#b9a582]/50'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span className="font-display text-[11px] text-[#f4c86a] font-bold">
                      {hud.collectedRelics.length}/{hud.totalRelics}
                    </span>
                  </div>
                )}

                {hud.stage === 'well' && (
                  <div className="flex items-center gap-2 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-[#ff6638] shadow-[0_0_8px_#ff6638]" />
                    <span className="font-display text-[11px] sm:text-xs tracking-[0.18em] text-[#ffb08a] font-bold uppercase">
                      Tutup Sumur
                    </span>
                  </div>
                )}

                {hud.stage === 'escape' && (
                  <div className="flex items-center gap-2 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-[#6ef2a4] shadow-[0_0_8px_#6ef2a4]" />
                    <span className="font-display text-[11px] sm:text-xs tracking-[0.18em] text-[#b8ffd4] font-bold uppercase">
                      Keluar Pintu Utama
                    </span>
                  </div>
                )}

                <div className="mt-0.5 text-[11px] text-[#c7b89e]/80 tracking-wide truncate">
                  {hud.roomLocal}
                </div>
              </div>

              {/* Subtle stamina bar (only visible when draining/recovering) */}
              <div
                className="h-1 w-32 sm:w-36 rounded-full bg-black/55 border border-[#c8ad7c]/20 overflow-hidden transition-opacity duration-300"
                style={{ opacity: hud.stamina < 0.98 ? 0.95 : 0 }}
              >
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.stamina * 100)}%`,
                    background:
                      hud.stamina < 0.25
                        ? '#d9483b'
                        : 'linear-gradient(90deg, #b9934c, #f2d48f)',
                  }}
                />
              </div>

              {/* Subtle status badge when hiding or crouching */}
              {(hud.hiding || hud.crouching) && (
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 w-fit rounded border border-[#9ac8dc]/35 bg-black/55 text-[10px] font-display tracking-[0.2em] text-[#cde8f4] uppercase">
                  {hud.hiding ? 'Sembunyi' : 'Merunduk'}
                </div>
              )}
            </div>

            {/* Top-right: Utility buttons + Minimap */}
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setShowMap((v) => !v)}
                  className={`${iconBtn} ${showMap ? 'border-[#d8b46a]/60' : 'opacity-65'}`}
                  aria-label="Tampilkan peta"
                  title="Peta (M)"
                >
                  <MapIcon className="w-4 h-4" />
                </button>
                {!hud.spectator && (
                  <button
                    type="button"
                    onClick={() => setShowTouch((v) => !v)}
                    className={`${iconBtn} ${showTouch ? 'border-[#d8b46a]/60' : 'opacity-65'}`}
                    aria-label="Kontrol sentuhan"
                    title="Kontrol Sentuhan"
                  >
                    <Smartphone className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className={iconBtn}
                  aria-label={hud.muted ? 'Aktifkan suara' : 'Bisukan'}
                >
                  {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                {hud.spectator ? (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToTitle()}
                    className={`${iconBtn} border-[#ff8a76]/45 text-[#ffc9bd] hover:border-[#ff8a76]/80`}
                    aria-label="Berhenti menonton"
                    title="Berhenti menonton (Esc)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.setPaused(true)}
                    className={iconBtn}
                    aria-label="Jeda"
                    title="Jeda (Esc)"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                )}
              </div>

              {showMap && (
                <Minimap
                  playerX={hud.playerX}
                  playerZ={hud.playerZ}
                  playerYaw={hud.playerYaw}
                  collected={hud.collectedRelics}
                  stage={hud.stage}
                  danger={hud.danger}
                  bellCues={hud.bellCues}
                  hiding={hud.hiding}
                />
              )}
            </div>
          </div>

          {/* Center subtle reticle */}
          {!hud.hiding && (
            <div className="fixed inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div
                className={`rounded-full transition-all duration-150 ${
                  hud.prompt
                    ? 'w-2.5 h-2.5 border border-[#f6c864] bg-[#f6c864]/40'
                    : 'w-1 h-1 bg-[#f0e6d2]/55'
                }`}
              />
            </div>
          )}

          {/* Directional Brass-Bell Indicator (crucial for mobile & tense spatial dread!) */}
          <div className="fixed inset-0 z-20 flex items-center justify-center pointer-events-none">
            {hud.bellCues.map((cue) => {
              const deg = (cue.angle * 180) / Math.PI;
              const alpha = Math.max(0, (1 - cue.age) * cue.strength);
              return (
                <div
                  key={cue.id}
                  className="absolute w-[180px] h-[180px] sm:w-[230px] sm:h-[230px]"
                  style={{
                    transform: `rotate(${deg}deg)`,
                    opacity: alpha,
                  }}
                >
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center">
                    <Bell className="w-4 h-4 text-[#f06449] drop-shadow-[0_0_8px_rgba(240,80,55,0.9)]" />
                    <div className="w-12 h-1 mt-0.5 rounded-full bg-gradient-to-r from-transparent via-[#e8553d] to-transparent" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Urgent warning if hiding with flashlight ON while Amena is right outside */}
          {hud.hiding && hud.hideLightWarning && (
            <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
              <div className="px-4 py-1.5 rounded border border-[#ff4d3d]/85 bg-[#4a0b08]/88 text-[#ffe6e2] font-display text-xs tracking-[0.22em] uppercase animate-pulse shadow-[0_0_20px_rgba(220,40,30,0.6)]">
                Matikan Lampu! {showTouch ? '' : '[F]'}
              </div>
            </div>
          )}

          {/* Brief atmospheric event toast */}
          {hud.toast && (
            <div
              key={hud.toastId}
              className={`fixed ${
                showMap ? 'top-[182px] sm:top-16' : 'top-20 sm:top-16'
              } left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 w-full max-w-[90vw] sm:max-w-md text-center`}
            >
              <p className="inline-block px-3.5 py-1.5 rounded bg-black/62 border border-[#c8ad7c]/28 text-xs sm:text-sm italic text-[#f2e5cc] tracking-wide shadow-lg">
                {hud.toast}
              </p>
            </div>
          )}

          {/* Desktop interact prompt (clickable + [E]) */}
          {!showTouch && !hud.spectator && hud.prompt && (
            <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-30">
              <button
                type="button"
                onClick={() => engineRef.current?.interact()}
                className="pulse-interact px-5 py-2.5 rounded-sm border border-[#f0c264]/75 bg-black/82 text-[#fff0cf] flex items-center gap-2.5 shadow-[0_0_22px_rgba(235,175,65,0.28)] cursor-pointer"
              >
                <span className="px-1.5 py-0.5 rounded bg-[#f0c264]/20 border border-[#f0c264]/60 font-display text-[11px] font-bold text-[#ffd985]">
                  {hud.prompt.keyHint}
                </span>
                <span className="font-display text-xs tracking-[0.18em] uppercase font-semibold">
                  {hud.prompt.label}
                </span>
                {hud.prompt.sublabel && (
                  <span className="text-xs italic text-[#cbb998]">
                    · {hud.prompt.sublabel}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Subtle bottom hint strip */}
          {hud.spectator ? (
            <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-[10px] font-display tracking-[0.18em] text-[#bfe8d2]/60 uppercase whitespace-nowrap text-center px-3">
              Menonton {hud.botName} bertahan · M Peta · Esc Berhenti
            </div>
          ) : (
            !showTouch && (
              <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none text-[10px] font-display tracking-[0.18em] text-[#cfc0a6]/55 uppercase whitespace-nowrap">
                {hud.pointerLocked ? 'WASD Bergerak' : 'Geser untuk Melihat · WASD Bergerak'} · Shift Lari ·
                C Renduk · F Lampu · E Gunakan
              </div>
            )
          )}
        </>
      )}

      {/* ==================== PAUSE OVERLAY ==================== */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-40 bg-black/82 flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-sm border border-[#c8ad7c]/40 bg-[#0d0b09]/92 p-6 flex flex-col items-center text-center shadow-2xl">
            <h2 className="font-display text-2xl tracking-[0.3em] pl-[0.3em] text-[#efe3cc] mb-1">
              JEDA
            </h2>
            <p className="text-xs italic text-[#b5a58c] mb-6">
              {hud.roomLocal} · {hud.collectedRelics.length}/{hud.totalRelics} Relik
            </p>
            <div className="w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="w-full py-2.5 rounded-sm border border-[#d8b16a]/75 bg-[#3c2714]/85 text-[#fff0d0] font-display text-xs tracking-[0.24em] uppercase flex items-center justify-center gap-2 hover:bg-[#4e331a] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" /> Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame(hud.difficulty)}
                className="w-full py-2.5 rounded-sm border border-[#c8ad7c]/30 bg-black/50 text-[#dfd1b8] font-display text-xs tracking-[0.24em] uppercase flex items-center justify-center gap-2 hover:border-[#c8ad7c]/65 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Mulai Ulang
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full py-2 rounded-sm text-[#a89880] hover:text-[#e8dcc6] font-display text-[11px] tracking-[0.24em] uppercase cursor-pointer"
              >
                Layar Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== GAME OVER (CAUGHT BY AMENA) ==================== */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#160404]/95 via-[#070202]/96 to-black flex flex-col items-center justify-center p-6 text-center fade-in-slow">
          <p className="font-display text-[11px] tracking-[0.42em] text-[#b8372b] uppercase mb-2">
            Pengabdi Setan
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-black tracking-[0.18em] pl-[0.18em] text-[#f0deda] drop-shadow-[0_0_28px_rgba(180,24,18,0.65)]">
            {hud.spectator
              ? `${hud.botName.toUpperCase()} DIMILIKI`
              : 'AMENA MENGAMBILMU'}
          </h2>
          <p className="mt-3 italic text-sm sm:text-base text-[#bfa69e]">
            {hud.spectator
              ? 'Rumah itu menjaga loncengnya. Kau hanya menonton.'
              : 'Jiwamu kini menjawab loncengnya.'}
          </p>
          <div className="mt-6 flex items-center gap-6 text-xs font-display tracking-[0.2em] text-[#c9b79f] uppercase">
            <span>
              Relik {hud.collectedRelics.length}/{hud.totalRelics}
            </span>
            <span className="opacity-35">|</span>
            <span>Waktu {formatTime(hud.elapsedSec)}</span>
          </div>
          <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={() =>
                hud.spectator
                  ? engineRef.current?.startSpectator()
                  : engineRef.current?.startGame(hud.difficulty)
              }
              className="px-8 py-3 rounded-sm border border-[#d64a3e]/80 bg-[#4c130f]/90 text-[#fff0ec] font-display text-xs sm:text-sm font-bold tracking-[0.25em] uppercase hover:bg-[#661914] active:scale-97 transition cursor-pointer"
            >
              {hud.spectator ? 'Saksikan Lagi' : 'Coba Lagi'}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToTitle()}
              className="px-6 py-3 rounded-sm border border-[#c8ad7c]/30 bg-black/50 text-[#cbbba2] font-display text-xs tracking-[0.22em] uppercase hover:border-[#c8ad7c]/65 cursor-pointer"
            >
              Beranda
            </button>
          </div>
        </div>
      )}

      {/* ==================== ESCAPED (VICTORY) ==================== */}
      {hud.phase === 'escaped' && (
        <div className="fixed inset-0 z-40 bg-gradient-to-b from-[#13202c]/92 via-[#0a1016]/94 to-[#050709] flex flex-col items-center justify-center p-6 text-center fade-in-slow">
          <p className="font-display text-[11px] tracking-[0.42em] text-[#d6b36c] uppercase mb-2">
            IKRAR RUSAK
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-black tracking-[0.2em] pl-[0.2em] text-[#f2ead8] drop-shadow-[0_0_26px_rgba(214,179,108,0.4)]">
            {hud.spectator ? `${hud.botName.toUpperCase()} MELARI` : 'KAMU MELARI'}
          </h2>
          <p className="mt-3 italic text-sm sm:text-base text-[#c4d0da]">
            {hud.spectator
              ? 'Dia berhasil keluar — lonceng Amena memudar dalam hujan. Bernapaslah.'
              : 'Lonceng Amena reda dalam hujan… untuk sementara.'}
          </p>
          <div className="mt-6 flex items-center gap-6 text-xs font-display tracking-[0.2em] text-[#dfd1b5] uppercase">
            <span>Waktu {formatTime(hud.elapsedSec)}</span>
            {hud.bestTimeSec !== null && (
              <>
                <span className="opacity-35">|</span>
                <span>Terbaik {formatTime(hud.bestTimeSec)}</span>
              </>
            )}
          </div>
          <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={() =>
                hud.spectator
                  ? engineRef.current?.startSpectator()
                  : engineRef.current?.startGame(hud.difficulty)
              }
              className="px-8 py-3 rounded-sm border border-[#d8b16a]/80 bg-[#3a2a14]/90 text-[#fff2d6] font-display text-xs sm:text-sm font-bold tracking-[0.25em] uppercase hover:bg-[#4e381b] active:scale-97 transition cursor-pointer"
            >
              {hud.spectator ? 'Saksikan Lagi' : 'Main Lagi'}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.returnToTitle()}
              className="px-6 py-3 rounded-sm border border-[#c8ad7c]/30 bg-black/50 text-[#cbbba2] font-display text-xs tracking-[0.22em] uppercase hover:border-[#c8ad7c]/65 cursor-pointer"
            >
              Beranda
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
