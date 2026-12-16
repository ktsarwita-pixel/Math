// Shared description of Amena's sculpted face (head-local space, +Z = forward, +Y = up).
// Used by BOTH the 3D model (geometry, eyes, teeth, lips, tongue) and the skin texture painter
// so every painted detail lines up accurately with the sculpted surface.

export const SKULL_RX = 0.124;
export const SKULL_RY = 0.178;
export const SKULL_RZ = 0.139;
export const SKULL_CY = 0.05;

export const EYE_X = 0.044;
export const EYE_Y = 0.075;

// Skull mesh resolution & strictly symmetric horizontal mouth slit
export const SKULL_COLS = 80;
export const SKULL_ROWS = 60;
export const MOUTH_ROW = 40; // theta = 120deg -> resting lip line
export const MOUTH_COL_CENTER = SKULL_COLS / 2; // 40 (exact front +Z)
export const MOUTH_COL_HALF = 5; // 5 quads left [35..39], 5 quads right [40..44]; corners at ix = 35, 45
export const MOUTH_COL_MIN = MOUTH_COL_CENTER - MOUTH_COL_HALF; // 35
export const MOUTH_COL_MAX = MOUTH_COL_CENTER + MOUTH_COL_HALF - 1; // 44 (inclusive quad index)
export const MOUTH_THETA = (MOUTH_ROW / SKULL_ROWS) * Math.PI;
export const MOUTH_LINE_Y = SKULL_CY + SKULL_RY * Math.cos(MOUTH_THETA); // ~ -0.039
export const MOUTH_AZ = (MOUTH_COL_HALF / SKULL_COLS) * Math.PI * 2; // 0.3927 rad (22.5 deg)
export const MOUTH_HALF_W = SKULL_RX * Math.sin(MOUTH_AZ) * Math.sin(MOUTH_THETA); // ~ 0.0411 m

// Realistic temporomandibular hinge (slightly above mouth line, just behind centerline)
export const JAW_PIVOT = { x: 0, y: 0.004, z: -0.008 };

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const gauss = (dx: number, dy: number, sx: number, sy: number): number =>
  Math.exp(-(dx * dx) / (2 * sx * sx) - (dy * dy) / (2 * sy * sy));

/** Subtle natural resting vertical offset of the mouth slit at x (gentle Cupid center & grim corners). */
export function mouthSlitOffsetY(x: number): number {
  const s = clamp(x / MOUTH_HALF_W, -1, 1);
  // Slight downward taper at the corners + subtle horizontal center
  return -0.0032 * s * s * s * s + 0.0012 * (1 - s * s);
}

/** Exact resting Y of the mouth slit at x. */
export function mouthSlitY(x: number): number {
  return MOUTH_LINE_Y + mouthSlitOffsetY(x);
}

/** Lip mask (0..1) returning how strongly (x, y) lies on the sculpted upper or lower vermilion lip. */
export function lipMask(x: number, y: number): { upper: number; lower: number } {
  const ax = Math.abs(x);
  const s = ax / MOUTH_HALF_W;
  if (s >= 1.06) return { upper: 0, lower: 0 };
  const across = Math.pow(Math.max(0, 1 - s * s), 0.72);
  const sy = mouthSlitY(x);
  const dy = y - sy;

  // Upper lip with Cupid's bow (peaks around |x| = 0.010, slight central dip at x = 0)
  const bow = 0.0068 * across + 0.0022 * gauss(ax - 0.010, 0, 0.006, 1) - 0.0014 * gauss(ax, 0, 0.0045, 1);
  const upper = dy > -0.0012 && bow > 0.0005 ? across * gauss(dy - bow * 0.48, 0, Math.max(0.0018, bow * 0.55), 1) : 0;

  // Lower lip: slightly fuller and rounder, tapering cleanly to corners
  const lowH = 0.0092 * across;
  const lower = dy < 0.0012 && lowH > 0.0005 ? across * gauss(dy + lowH * 0.46, 0, Math.max(0.002, lowH * 0.56), 1) : 0;

  return { upper: clamp(upper, 0, 1), lower: clamp(lower, 0, 1) };
}

/** Depth (metres) the face surface is pushed INWARD at (x, y). Negative = raised (nose, brow, lips, chin). */
export function faceDisp(x: number, y: number): number {
  const ax = Math.abs(x);
  let d = 0;

  // Deep hollow eye sockets
  d += 0.017 * gauss(ax - EYE_X, y - EYE_Y, 0.021, 0.0165);
  // Gaunt sunken cheeks & temples
  d += 0.011 * gauss(ax - 0.064, y + 0.012, 0.026, 0.03);
  d += 0.006 * gauss(ax - 0.1, y - 0.06, 0.02, 0.04);
  // Heavy brow ridge + glabella
  d -= 0.008 * gauss(ax - 0.04, y - 0.101, 0.032, 0.009);
  d -= 0.006 * gauss(ax, y - 0.098, 0.014, 0.012);

  // Thin pinched nose: bridge -> tip
  const t = clamp((0.104 - y) / 0.094, 0, 1);
  const noseMask = smoothstep(0.0, 0.02, y) * (1 - smoothstep(0.09, 0.115, y));
  const noseH = 0.006 + 0.01 * Math.pow(t, 1.4);
  const noseW = 0.0055 + 0.0055 * t;
  d -= noseH * noseMask * gauss(ax, 0, noseW, 1e6);
  // Nostril wings
  d -= 0.005 * gauss(ax - 0.014, y - 0.012, 0.008, 0.007);

  // Subtle philtrum groove between nose septum and Cupid's bow
  d += 0.0022 * gauss(ax, y + 0.014, 0.0045, 0.012);
  // Subtle nasolabial folds flanking the mouth
  const foldT = clamp((0.008 - y) / 0.056, 0, 1);
  const foldX = 0.019 + foldT * 0.032;
  d += 0.0028 * smoothstep(0, 0.25, foldT) * (1 - smoothstep(0.75, 1, foldT)) * gauss(ax - foldX, 0, 0.006, 1);

  // Sculpted organic upper & lower lip rolls integrated directly into the face mesh
  const lm = lipMask(x, y);
  d -= 0.0038 * lm.upper + 0.0046 * lm.lower;
  // Crisp slight tuck right along the mouth corner
  d += 0.0026 * gauss(ax - MOUTH_HALF_W, y - mouthSlitY(MOUTH_HALF_W), 0.0055, 0.0045);

  // Subtle mentolabial crease below lower lip + sculpted chin prominence
  d += 0.0035 * gauss(x, y + 0.062, 0.028, 0.0085);
  d -= 0.0042 * gauss(x, y + 0.088, 0.026, 0.016);

  return d;
}

/** Multiplier (0..1) used to darken vertex colours in the sockets, under the brow, etc. */
export function faceShade(x: number, y: number): number {
  const ax = Math.abs(x);
  let s = 1;
  s -= 0.82 * gauss(ax - EYE_X, y - EYE_Y, 0.025, 0.02); // socket shadow
  s -= 0.3 * gauss(ax - EYE_X, y - 0.047, 0.022, 0.009); // eye bags
  s -= 0.32 * gauss(ax - 0.04, y - 0.098, 0.034, 0.01); // brow shadow
  s -= 0.36 * gauss(ax - 0.064, y + 0.012, 0.028, 0.032); // cheek hollows
  s -= 0.2 * gauss(ax - 0.1, y - 0.06, 0.02, 0.04); // temples
  s -= 0.26 * gauss(x, y - MOUTH_LINE_Y, 0.048, 0.018); // subtle bruised mouth area
  s -= 0.24 * gauss(ax - MOUTH_HALF_W, y - mouthSlitY(MOUTH_HALF_W), 0.009, 0.006); // mouth corner crease
  s -= 0.45 * gauss(ax - 0.0095, y - 0.007, 0.007, 0.005); // under-nose shadow
  s -= 0.16 * gauss(x, y + 0.062, 0.026, 0.008); // under-lip shadow
  return clamp(s, 0.12, 1);
}

/** Front (+Z) surface of the un-sculpted skull ellipsoid. */
export function ellipsoidFrontZ(x: number, y: number): number {
  const nx = x / SKULL_RX;
  const ny = (y - SKULL_CY) / SKULL_RY;
  const q = 1 - nx * nx - ny * ny;
  return q > 0 ? SKULL_RZ * Math.sqrt(q) : 0;
}

/** Front (+Z) surface of the SCULPTED skull (matches the generated mesh). */
export function skullFrontZ(x: number, y: number): number {
  const ez = ellipsoidFrontZ(x, y);
  const m = smoothstep(0.22, 0.55, ez / SKULL_RZ);
  return ez - faceDisp(x, y) * m;
}

/** Map a head-local (x, y) on the FRONT of the skull to canvas pixels of the sphere-mapped skin texture. */
export function headToCanvas(x: number, y: number, W: number, H: number): { cx: number; cy: number } {
  const ny = clamp((y - SKULL_CY) / SKULL_RY, -0.999, 0.999);
  const theta = Math.acos(ny);
  const sinT = Math.sqrt(1 - ny * ny);
  const sx = clamp(x / SKULL_RX / sinT, -1, 1);
  const phi = Math.acos(-sx);
  const u = (phi + Math.PI / 2) / (Math.PI * 2);
  return { cx: u * W, cy: (theta / Math.PI) * H };
}

/** Canvas pixels per metre (horizontal, vertical) of the sphere mapping at head-local height y. */
export function canvasScaleAt(y: number, W: number, H: number): { sx: number; sy: number } {
  const ny = clamp((y - SKULL_CY) / SKULL_RY, -0.97, 0.97);
  const sinT = Math.sqrt(1 - ny * ny);
  return {
    sx: W / (2 * Math.PI * SKULL_RX * sinT),
    sy: H / (Math.PI * SKULL_RY * sinT),
  };
}
