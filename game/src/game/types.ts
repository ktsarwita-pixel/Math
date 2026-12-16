export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'jumpscare'
  | 'cutscene'
  | 'gameover'
  | 'escaped';

export type CutsceneKind = 'intro' | 'caught' | 'escape';

export type Difficulty = 'normal' | 'nightmare';

export type RelicId = 'bell' | 'vinyl' | 'keris' | 'key' | 'mirror' | 'diary';

export type ObjectiveStage = 'relics' | 'well' | 'escape';

export type AmenaState =
  | 'intro'
  | 'patrol'
  | 'stalk'
  | 'investigate'
  | 'chase'
  | 'search_wardrobe'
  | 'banished';

export interface WallOpening {
  kind: 'door' | 'window' | 'frontdoor';
  start: number; // coordinate along the wall axis
  end: number;
  sill: number; // bottom Y (0 for doors)
  top: number; // top Y
}

export interface WallSpec {
  id: string;
  axis: 'x' | 'z'; // 'x' means runs along X at fixed Z; 'z' means runs along Z at fixed X
  fixed: number;
  from: number;
  to: number;
  height: number;
  thickness: number;
  material: 'interior' | 'courtyard';
  openings: WallOpening[];
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  blocksSight: boolean;
}

export interface RoomDef {
  id: string;
  name: string;
  localName: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  outdoor?: boolean;
}

export interface RelicDef {
  id: RelicId;
  name: string;
  localName: string;
  roomId: string;
  x: number;
  y: number;
  z: number;
  color: string;
}

export interface WardrobeDef {
  id: string;
  x: number;
  z: number;
  yaw: number; // direction the wardrobe doors face (radians, 0 = -Z, PI = +Z, PI/2 = -X, -PI/2 = +X)
  facingX: number;
  facingZ: number;
  exitX: number;
  exitZ: number;
  peekX: number;
  peekZ: number;
  outdoor?: boolean;
}

export interface NavNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
}

export interface InteractPrompt {
  kind: 'relic' | 'hide' | 'exit_hide' | 'well' | 'well_locked' | 'door' | 'door_locked';
  id: string;
  label: string;
  sublabel?: string;
  keyHint: string;
}

export interface BellCue {
  id: number;
  x: number;
  z: number;
  angle: number; // relative to player forward (-PI..PI, 0 = ahead, + = right)
  strength: number; // 0..1
  age: number; // 0..1 normalized lifetime
}

export interface HudSnapshot {
  phase: GamePhase;
  difficulty: Difficulty;
  stage: ObjectiveStage;
  collectedRelics: RelicId[];
  totalRelics: number;
  wellSealed: boolean;
  roomName: string;
  roomLocal: string;
  stamina: number; // 0..1
  sprinting: boolean;
  crouching: boolean;
  flashlightOn: boolean;
  hiding: boolean;
  hideLightWarning: boolean;
  danger: number; // 0..1 proximity/fear level
  amenaState: AmenaState;
  prompt: InteractPrompt | null;
  toast: string | null;
  toastId: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  bellCues: BellCue[];
  muted: boolean;
  pointerLocked: boolean;
  elapsedSec: number;
  jumpscareProgress: number; // 0..1
  lightningFlash: number; // 0..1
  isOutdoor: boolean;
  bestTimeSec: number | null;
  spectator: boolean;
  botName: string;
  cutsceneKind: CutsceneKind | null;
  cutsceneSubtitle: string;
  cutsceneFade: number; // 0..1 black fade between cinematic shots
}
