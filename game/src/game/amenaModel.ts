import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TexturePack } from './textures';
import type { AmenaState } from './types';
import {
  EYE_X,
  EYE_Y,
  JAW_PIVOT,
  MOUTH_AZ,
  MOUTH_COL_CENTER,
  MOUTH_COL_HALF,
  MOUTH_HALF_W,
  MOUTH_LINE_Y,
  MOUTH_ROW,
  SKULL_COLS,
  SKULL_CY,
  SKULL_ROWS,
  SKULL_RX,
  SKULL_RY,
  SKULL_RZ,
  faceDisp,
  faceShade,
  lipMask,
  mouthSlitOffsetY,
  mouthSlitY,
  skullFrontZ,
  smoothstep,
} from './faceSpec';

export interface AmenaRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  mouthVoid: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  bellPivot: THREE.Group;
  veil: THREE.Mesh;
  hairStrands: THREE.Mesh[];
  auraLight: THREE.PointLight;
  eyeMat: THREE.MeshBasicMaterial;
  setVisible: (v: boolean) => void;
  setOpacity: (alpha: number) => void;
  /** World-space point her eyes should follow (usually the player's camera). */
  setGaze: (target: THREE.Vector3) => void;
  update: (
    dt: number,
    time: number,
    state: AmenaState,
    speed: number,
    bellShake: number,
    jumpscare: boolean,
    scareProgress?: number
  ) => void;
}

/**
 * Smooth continuous curved side-hair curtain hugging one side of the face (left/right),
 * strictly OUTSIDE the skull ellipsoid and ending cleanly above the shoulder line.
 */
function makeSideCurtain(side: -1 | 1): THREE.BufferGeometry {
  const cols = 6;
  const rows = 8;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const gp = g.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    // u: 0 (temple edge framing face) -> 1 (back blending seamlessly into hair cap)
    const u = gp.getX(i) + 0.5;
    // v: 0 (top at crown hairline) -> 1 (bottom tattered tip near jaw/neck)
    const v = 0.5 - gp.getY(i);

    // Three.js SphereGeometry convention: phi = PI/2 is +Z (front), PI is +X, 3PI/2 is -Z (back)
    // Right side (side=+1): temple phi=0.72*PI -> back phi=1.35*PI
    // Left side  (side=-1): temple phi=0.28*PI -> back phi=-0.35*PI
    const azFront = side === 1 ? Math.PI * 0.72 : Math.PI * 0.28;
    const azBack = side === 1 ? Math.PI * 1.38 : -Math.PI * 0.38;
    const az = azFront + (azBack - azFront) * u;

    // Slight uneven ragged bottom length (longest near ears, wispy near face)
    const tipMod = 0.82 + Math.sin(u * Math.PI * 3.1 + side) * 0.14 + u * 0.14;
    const len = 0.34 * tipMod;

    // Upper portion wraps around the skull; lower portion hangs straight down outside cheek/jaw
    const phiTop = 0.42;
    const phiEq = Math.PI * 0.52;
    const wrap = Math.min(1, v * 1.85);
    const phi = phiTop + (phiEq - phiTop) * wrap;
    const drop = Math.max(0, v - 0.48) * len * 1.35;
    const y = SKULL_CY + SKULL_RY * Math.cos(phi) - drop;

    const sinPhi = Math.max(0.32, Math.sin(phi));
    // Strictly outside skull (1.06x..1.14x) + gentle outward flare at bottom
    const pad = 1.07 + u * 0.04 + v * v * 0.12;
    const wave = Math.sin(v * 6.0 + u * 5.0 + side * 2.0) * 0.006 * v;

    // Three.js convention: x = -cos(phi)*sin(theta), z = sin(phi)*sin(theta)
    const x = -SKULL_RX * Math.cos(az) * sinPhi * pad + side * wave;
    const z = SKULL_RZ * Math.sin(az) * sinPhi * pad + wave * 0.5;
    gp.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Build a smooth flowing rear cape / mantle mesh (NO flat rectangle, NO Math.min crushing!).
 * Anchors cleanly along the curved shoulder back line and billows strictly behind both gown & hair.
 */
function makeFlowingCape(opts: {
  topY: number;
  length: number;
  topHalfW: number;
  botHalfW: number;
  topBackZ: number; // centerline Z at top (negative)
  botBackZ: number; // centerline Z at bottom (more negative)
  wrapCurveTop: number; // slight forward wrap at shoulder edges
  wrapCurveBot: number; // curved cloak arc at bottom
  pleatAmp: number;
  raggedAmp: number;
  seed: number;
  cols?: number;
  rows?: number;
}): THREE.BufferGeometry {
  const cols = opts.cols ?? 14;
  const rows = opts.rows ?? 10;
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const gp = g.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const u = gp.getX(i) * 2; // -1 (left) .. +1 (right)
    const t = 0.5 - gp.getY(i); // 0 (top shoulder) .. 1 (bottom hem)

    const halfW = opts.topHalfW + (opts.botHalfW - opts.topHalfW) * Math.pow(t, 0.85);
    const x = u * halfW;

    // Organic tattered hem scallop along bottom edge
    const hemRagged =
      t > 0.7
        ? ((t - 0.7) / 0.3) *
          opts.raggedAmp *
          (Math.sin(u * 9.5 + opts.seed) * 0.55 + Math.cos(u * 17.0 - opts.seed) * 0.45)
        : 0;
    // Slight arched shoulder drop at outer edges so cape hugs shoulders seamlessly
    const shoulderArch = (1 - t) * u * u * 0.038;
    const y = opts.topY - t * opts.length - shoulderArch + hemRagged;

    // Smooth curved cloak profile wrapping around rear of body (center furthest -Z, edges curve slightly closer to ±X side — NEVER past z = -0.14!)
    const centerZ = opts.topBackZ + (opts.botBackZ - opts.topBackZ) * Math.pow(t, 0.9);
    const wrap = opts.wrapCurveTop + (opts.wrapCurveBot - opts.wrapCurveTop) * t;
    const pleat =
      Math.sin(u * Math.PI * 3.5 + t * 2.0 + opts.seed) * opts.pleatAmp * (0.15 + 0.85 * t);
    const z = centerZ + u * u * wrap + pleat;

    gp.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

interface DeformableSkull {
  geo: THREE.BufferGeometry;
  /** Vertex indices along upper & lower inner lip rims (for anchoring delicate corner saliva strands). */
  upperLipIdx: number[]; // length MOUTH_COL_HALF*2 + 1 (ix = 35..45)
  lowerLipIdx: number[]; // length MOUTH_COL_HALF*2 + 1 (ix = 35..45)
  update: (open: number, snarl: number, pro: number) => void;
}

/**
 * Builds Amena's sculpted head as a SINGLE continuous mesh with a strictly symmetric horizontal
 * mouth slit (sealed corners at MOUTH_COL_CENTER +- MOUTH_COL_HALF), smooth vertex-weighted
 * jaw & cheek deformation (zero nutcracker seams!), sculpted lips + tucked inner lip thickness,
 * and fast localized normal updates when the jaw moves.
 */
function buildDeformableSkull(): DeformableSkull {
  const cols = SKULL_COLS;
  const rows = SKULL_ROWS;
  const stride = cols + 1;
  const baseCount = stride * (rows + 1);

  const cornerL = MOUTH_COL_CENTER - MOUTH_COL_HALF; // 35
  const cornerR = MOUTH_COL_CENTER + MOUTH_COL_HALF; // 45
  const slitSpan = MOUTH_COL_HALF * 2 + 1; // 11 vertices (35..45)
  const innerSlitCount = MOUTH_COL_HALF * 2 - 1; // 9 interior vertices (36..44)

  // Vertex layout:
  //   [0 .. baseCount-1]                       : main sphere grid (MOUTH_ROW holds upper lip rim)
  //   [dupStart .. dupStart+innerSlitCount-1]  : duplicated lower lip rim (36..44)
  //   [upInStart .. upInStart+slitSpan-1]      : tucked upper inner lip flange (35..45)
  //   [loInStart .. loInStart+slitSpan-1]      : tucked lower inner lip flange (35..45)
  const dupStart = baseCount;
  const upInStart = dupStart + innerSlitCount;
  const loInStart = upInStart + slitSpan;
  const vCount = loInStart + slitSpan;

  const basePos = new Float32Array(vCount * 3);
  const pos = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const colr = new Float32Array(vCount * 3);
  const jawW = new Float32Array(vCount);
  const snarlW = new Float32Array(vCount);

  let k = 0;
  for (let iy = 0; iy <= rows; iy++) {
    const vRaw = iy / rows;
    const theta = vRaw * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    // Smooth vertical feather so rows flow into the curved mouth slit without crossing
    const rowEnv = Math.exp(-Math.pow((iy - MOUTH_ROW) / 2.8, 2));

    for (let ix = 0; ix <= cols; ix++) {
      const u = ix / cols;
      const phi = -Math.PI / 2 + u * Math.PI * 2;
      const ux = -Math.cos(phi) * sinT;
      const uz = Math.sin(phi) * sinT;

      const x = ux * SKULL_RX;
      let y = cosT * SKULL_RY + SKULL_CY;
      if (uz > 0.35 && rowEnv > 0.002) {
        const horizEnv = 1 - smoothstep(MOUTH_HALF_W * 0.9, MOUTH_HALF_W * 1.45, Math.abs(x));
        y += mouthSlitOffsetY(x) * rowEnv * horizEnv;
      }

      // Compute UV v from final y so textures.ts headToCanvas(x, y) lines up pixel-accurately!
      const ny = Math.max(-0.999, Math.min(0.999, (y - SKULL_CY) / SKULL_RY));
      const sinTy = Math.sqrt(1 - ny * ny);
      const uxBase = Math.max(-1, Math.min(1, -Math.cos(phi)));
      const uzBase = Math.sin(phi);
      const zEllip = uzBase * SKULL_RZ * sinTy;
      let z = uz > 0 ? zEllip : uz * SKULL_RZ;

      let shade = 1;
      let lipU = 0;
      let lipL = 0;
      if (uz > 0) {
        const maskD = smoothstep(0.22, 0.55, zEllip / SKULL_RZ);
        z -= faceDisp(x, y) * maskD;
        const maskS = smoothstep(0.1, 0.4, zEllip / SKULL_RZ);
        shade = 1 - (1 - faceShade(x, y)) * maskS;
        const lm = lipMask(x, y);
        lipU = lm.upper * maskS;
        lipL = lm.lower * maskS;
      }

      basePos[k * 3] = pos[k * 3] = x;
      basePos[k * 3 + 1] = pos[k * 3 + 1] = y;
      basePos[k * 3 + 2] = pos[k * 3 + 2] = z;
      uvs[k * 2] = u;
      uvs[k * 2 + 1] = 1 - Math.acos(ny) / Math.PI;

      // Subtle corpse-plum vertex tint blended cleanly onto sculpted vermilion lips
      const lipT = Math.min(1, Math.max(lipU, lipL)) * 0.62;
      const cr = shade * (1 - lipT) + 0.48 * lipT;
      const cg = shade * 0.95 * (1 - lipT) + 0.21 * lipT;
      const cb = shade * 0.97 * (1 - lipT) + 0.26 * lipT;
      colr[k * 3] = cr;
      colr[k * 3 + 1] = cg;
      colr[k * 3 + 2] = cb;

      // Smooth vertex weights for jaw drop (below mouth) and subtle upper-lip snarl (above mouth)
      const az = ((ix - MOUTH_COL_CENTER) / cols) * Math.PI * 2;
      if (iy > MOUTH_ROW && uz > 0.05) {
        const dy = Math.max(0, mouthSlitY(x) - y);
        const downT = smoothstep(0.0, 0.036, dy);
        // Starts exactly at MOUTH_AZ (0 at corners) and widens gently across the lower jaw/chin
        const outerAz = MOUTH_AZ + downT * 0.34;
        const latU = Math.min(1, Math.abs(az) / outerAz);
        const latPow = 1.35 * (1 - downT) + 0.85 * downT;
        const latW = Math.pow(Math.cos(latU * Math.PI * 0.5), latPow);
        // Feather cleanly to 0 at the bottom skull pole so the head stays welded to the neck
        const baseFade = 1 - smoothstep(0.064, 0.088, dy);
        jawW[k] = latW * baseFade;
      }
      if (iy <= MOUTH_ROW && uz > 0.3 && Math.abs(az) < MOUTH_AZ) {
        const upDy = y - mouthSlitY(x);
        if (upDy >= -0.002 && upDy < 0.026) {
          const vert = 1 - smoothstep(0.0, 0.026, Math.max(0, upDy));
          const s = az / MOUTH_AZ;
          snarlW[k] = vert * Math.pow(Math.max(0, 1 - s * s), 0.9);
        }
      }
      void uxBase;
      k++;
    }
  }

  // Copy 9 interior lower-slit vertices (ix = 36..44) with jaw weight tapering to 0 at corners
  for (let i = 0; i < innerSlitCount; i++) {
    const ix = cornerL + 1 + i;
    const src = MOUTH_ROW * stride + ix;
    const dst = dupStart + i;
    basePos[dst * 3] = pos[dst * 3] = basePos[src * 3];
    basePos[dst * 3 + 1] = pos[dst * 3 + 1] = basePos[src * 3 + 1];
    basePos[dst * 3 + 2] = pos[dst * 3 + 2] = basePos[src * 3 + 2];
    uvs[dst * 2] = uvs[src * 2];
    uvs[dst * 2 + 1] = uvs[src * 2 + 1];
    colr[dst * 3] = colr[src * 3];
    colr[dst * 3 + 1] = colr[src * 3 + 1];
    colr[dst * 3 + 2] = colr[src * 3 + 2];
    const s = (ix - MOUTH_COL_CENTER) / MOUTH_COL_HALF;
    jawW[dst] = Math.pow(Math.cos(s * Math.PI * 0.5), 1.35);
    snarlW[dst] = 0;
  }

  // Build tucked inner lip flange vertices (gives lips real physical 3D thickness & dark wet mucosa rim)
  const upperLipIdx: number[] = [];
  const lowerLipIdx: number[] = [];
  for (let j = 0; j < slitSpan; j++) {
    const ix = cornerL + j;
    const upOuter = MOUTH_ROW * stride + ix;
    const loOuter = ix > cornerL && ix < cornerR ? dupStart + (ix - cornerL - 1) : upOuter;
    const s = (ix - MOUTH_COL_CENTER) / MOUTH_COL_HALF;
    const tuck = 0.0085 * (0.45 + 0.55 * (1 - s * s));

    const uIn = upInStart + j;
    basePos[uIn * 3] = pos[uIn * 3] = basePos[upOuter * 3] * 0.96;
    basePos[uIn * 3 + 1] = pos[uIn * 3 + 1] = basePos[upOuter * 3 + 1] + 0.0022 * (1 - s * s);
    basePos[uIn * 3 + 2] = pos[uIn * 3 + 2] = basePos[upOuter * 3 + 2] - tuck;
    uvs[uIn * 2] = uvs[upOuter * 2];
    uvs[uIn * 2 + 1] = uvs[upOuter * 2 + 1];
    colr[uIn * 3] = 0.24;
    colr[uIn * 3 + 1] = 0.06;
    colr[uIn * 3 + 2] = 0.08;
    jawW[uIn] = 0;
    snarlW[uIn] = snarlW[upOuter];
    upperLipIdx.push(uIn);

    const lIn = loInStart + j;
    basePos[lIn * 3] = pos[lIn * 3] = basePos[loOuter * 3] * 0.96;
    basePos[lIn * 3 + 1] = pos[lIn * 3 + 1] = basePos[loOuter * 3 + 1] - 0.0024 * (1 - s * s);
    basePos[lIn * 3 + 2] = pos[lIn * 3 + 2] = basePos[loOuter * 3 + 2] - tuck;
    uvs[lIn * 2] = uvs[loOuter * 2];
    uvs[lIn * 2 + 1] = uvs[loOuter * 2 + 1];
    colr[lIn * 3] = 0.24;
    colr[lIn * 3 + 1] = 0.06;
    colr[lIn * 3 + 2] = 0.08;
    jawW[lIn] = jawW[loOuter];
    snarlW[lIn] = 0;
    lowerLipIdx.push(lIn);
  }

  // Build triangles (referencing duplicated lower-slit vertices on quads immediately below MOUTH_ROW)
  const indices: number[] = [];
  const lowerVert = (ix: number) =>
    ix > cornerL && ix < cornerR ? dupStart + (ix - cornerL - 1) : MOUTH_ROW * stride + ix;

  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy === MOUTH_ROW ? lowerVert(ix + 1) : iy * stride + ix + 1;
      const b = iy === MOUTH_ROW ? lowerVert(ix) : iy * stride + ix;
      const c = (iy + 1) * stride + ix;
      const d = (iy + 1) * stride + ix + 1;
      if (iy !== 0) indices.push(a, b, d);
      if (iy !== rows - 1) indices.push(b, c, d);
    }
  }

  // Upper & lower tucked inner lip flange quads (facing into the mouth opening)
  for (let j = 0; j < slitSpan - 1; j++) {
    const ix = cornerL + j;
    const o0 = MOUTH_ROW * stride + ix;
    const o1 = MOUTH_ROW * stride + ix + 1;
    const i0 = upInStart + j;
    const i1 = upInStart + j + 1;
    indices.push(o0, i0, o1, i0, i1, o1);

    const l0 = lowerVert(ix);
    const l1 = lowerVert(ix + 1);
    const j0 = loInStart + j;
    const j1 = loInStart + j + 1;
    indices.push(l0, l1, j0, l1, j1, j0);
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  // Pre-collect only active deformed vertices & adjacent triangles for fast per-frame updates
  const activeList: number[] = [];
  const isActive = new Uint8Array(vCount);
  for (let i = 0; i < vCount; i++) {
    if (jawW[i] > 0.0005 || snarlW[i] > 0.0005) {
      activeList.push(i);
      isActive[i] = 1;
    }
  }
  const activeIdx = new Int32Array(activeList);

  const dirtyTriSet: number[] = [];
  const dirtyVertFlag = new Uint8Array(vCount);
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t];
    const ib = indices[t + 1];
    const ic = indices[t + 2];
    if (isActive[ia] || isActive[ib] || isActive[ic]) {
      dirtyTriSet.push(ia, ib, ic);
      dirtyVertFlag[ia] = dirtyVertFlag[ib] = dirtyVertFlag[ic] = 1;
    }
  }
  // Include all triangles touching dirty vertices so boundary normals stay smooth
  const normTris: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t];
    const ib = indices[t + 1];
    const ic = indices[t + 2];
    if (dirtyVertFlag[ia] || dirtyVertFlag[ib] || dirtyVertFlag[ic]) {
      normTris.push(ia, ib, ic);
    }
  }
  const dirtyVertList: number[] = [];
  for (let i = 0; i < vCount; i++) if (dirtyVertFlag[i]) dirtyVertList.push(i);
  const dirtyVerts = new Int32Array(dirtyVertList);
  const dirtyTris = new Int32Array(normTris);
  const nrmAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const nrm = nrmAttr.array as Float32Array;
  nrmAttr.setUsage(THREE.DynamicDrawUsage);

  let lastOpen = -99;
  let lastSnarl = -99;
  let lastPro = -99;

  const update = (open: number, snarl: number, pro: number) => {
    if (
      Math.abs(open - lastOpen) < 0.0008 &&
      Math.abs(snarl - lastSnarl) < 0.0008 &&
      Math.abs(pro - lastPro) < 0.0002
    ) {
      return;
    }
    lastOpen = open;
    lastSnarl = snarl;
    lastPro = pro;

    const py = JAW_PIVOT.y;
    const pz = JAW_PIVOT.z;

    for (let i = 0; i < activeIdx.length; i++) {
      const idx = activeIdx[i];
      const bx = basePos[idx * 3];
      const by = basePos[idx * 3 + 1];
      const bz = basePos[idx * 3 + 2];
      let x = bx;
      let y = by;
      let z = bz;

      const jw = jawW[idx];
      if (jw > 0) {
        const ang = open * jw;
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const dy = by - py;
        const dz = bz - pz;
        y = py + dy * c - dz * sn;
        z = pz + dy * sn + dz * c + pro * jw;
        // Subtle inward pull of stretched cheeks (never pinches center front)
        const cheekPull = jw * (1 - jw) * open * 0.012;
        x = bx * (1 - cheekPull);
      }

      const sw = snarlW[idx];
      if (sw > 0 && snarl > 0) {
        y += snarl * 0.0052 * sw;
        z += snarl * 0.0018 * sw;
      }

      pos[idx * 3] = x;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;

    // Recompute normals strictly on the deformed face/jaw neighborhood
    for (let i = 0; i < dirtyVerts.length; i++) {
      const vi = dirtyVerts[i] * 3;
      nrm[vi] = nrm[vi + 1] = nrm[vi + 2] = 0;
    }
    for (let t = 0; t < dirtyTris.length; t += 3) {
      const ia = dirtyTris[t] * 3;
      const ib = dirtyTris[t + 1] * 3;
      const ic = dirtyTris[t + 2] * 3;
      const abx = pos[ib] - pos[ia];
      const aby = pos[ib + 1] - pos[ia + 1];
      const abz = pos[ib + 2] - pos[ia + 2];
      const acx = pos[ic] - pos[ia];
      const acy = pos[ic + 1] - pos[ia + 1];
      const acz = pos[ic + 2] - pos[ia + 2];
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      if (dirtyVertFlag[dirtyTris[t]]) {
        nrm[ia] += nx;
        nrm[ia + 1] += ny;
        nrm[ia + 2] += nz;
      }
      if (dirtyVertFlag[dirtyTris[t + 1]]) {
        nrm[ib] += nx;
        nrm[ib + 1] += ny;
        nrm[ib + 2] += nz;
      }
      if (dirtyVertFlag[dirtyTris[t + 2]]) {
        nrm[ic] += nx;
        nrm[ic + 1] += ny;
        nrm[ic + 2] += nz;
      }
    }
    for (let i = 0; i < dirtyVerts.length; i++) {
      const vi = dirtyVerts[i] * 3;
      const l = Math.hypot(nrm[vi], nrm[vi + 1], nrm[vi + 2]) || 1;
      nrm[vi] /= l;
      nrm[vi + 1] /= l;
      nrm[vi + 2] /= l;
    }
    nrmAttr.needsUpdate = true;
  };

  // Start slightly parted so her mouth reads organically even before first frame
  update(0.03, 0, 0);
  return { geo, upperLipIdx, lowerLipIdx, update };
}

interface ArticulatedTongue {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  /** Update the curved tongue in mandible-local space (head-rest coords). Zero chin/tooth clipping! */
  update: (extend: number, curl: number, wag: number, quiver: number) => void;
}

/**
 * Builds a closed, tapered, median-grooved 3D tongue mesh whose spine is solved parametrically
 * each frame so it rests cleanly behind the lower teeth when retracted, rises smoothly OVER the
 * lower teeth & lower lip when extending, and curls downward strictly OUTSIDE the chin skin.
 */
function buildArticulatedTongue(): ArticulatedTongue {
  const segsR = 12; // cross-section ring
  const segsV = 12; // root -> tip
  const ringStride = segsR + 1;
  const vCount = (segsV + 1) * ringStride;

  const pos = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3);
  const idx: number[] = [];

  // Vertex colors: dark blood-purple root -> bruised pallid crimson body -> wet plum groove/tip
  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    for (let ir = 0; ir <= segsR; ir++) {
      const ang = (ir / segsR) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const groove = sa > 0 ? Math.exp(-Math.pow(ca / 0.24, 2)) * sa * Math.sin(v * Math.PI) : 0;
      const base = 0.35 + 0.65 * smoothstep(0.05, 0.55, v);
      const dark = (1 - 0.42 * groove) * (sa < 0 ? 0.68 : 1);
      const k = (iv * ringStride + ir) * 3;
      col[k] = (0.68 * base - 0.1 * v) * dark;
      col[k + 1] = 0.18 * base * dark;
      col[k + 2] = (0.22 * base + 0.05 * v) * dark;
    }
  }

  // CCW outward triangles: (b - a) = +ring (+Y at ang=0), (c - a) = +Z => (+Y)x(+Z) = (+X) outward
  for (let iv = 0; iv < segsV; iv++) {
    for (let ir = 0; ir < segsR; ir++) {
      const a = iv * ringStride + ir;
      const b = iv * ringStride + ir + 1;
      const c = (iv + 1) * ringStride + ir;
      const d = (iv + 1) * ringStride + ir + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);

  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x2c070b),
    emissiveIntensity: 0.52,
    transparent: false,
    opacity: 1,
  });

  const mesh = new THREE.Mesh(geo, mat);

  // Pre-allocated spine arrays (zero GC)
  const spX = new Float32Array(segsV + 1);
  const spY = new Float32Array(segsV + 1);
  const spZ = new Float32Array(segsV + 1);

  const halfW = (v: number) =>
    0.0165 * Math.sin(Math.pow(1 - v, 0.56) * Math.PI * 0.5) * (0.72 + 0.28 * smoothstep(0, 0.25, v));
  const halfH = (v: number) =>
    0.0052 * Math.sin(Math.pow(1 - v, 0.6) * Math.PI * 0.5) * (1.2 - 0.52 * v);

  let lastE = -99;
  let lastC = -99;
  let lastW = -99;
  let lastQ = -99;

  // Lower teeth live at z ~ 0.105 (top y ~ MOUTH_LINE_Y - 0.0005), outer lower lip roll at z ~ 0.125
  const ROOT_Y = MOUTH_LINE_Y - 0.016; // -0.055
  const ROOT_Z = 0.036;
  const LIP_CROSS_Y = MOUTH_LINE_Y + 0.0032; // -0.0358 (safely above lower teeth & lip rim)

  const update = (extend: number, curl: number, wag: number, quiver: number) => {
    const e = Math.max(0, Math.min(1, extend));
    if (
      Math.abs(e - lastE) < 0.001 &&
      Math.abs(curl - lastC) < 0.002 &&
      Math.abs(wag - lastW) < 0.002 &&
      Math.abs(quiver - lastQ) < 0.0004
    ) {
      return;
    }
    lastE = e;
    lastC = curl;
    lastW = wag;
    lastQ = quiver;

    // Retracted tip ends at z = 0.094 (1.1 cm strictly behind lower teeth at 0.105).
    // Extended tip glides smoothly across the lower lip (z ~ 0.125) and drapes ~3.2 cm outside it.
    const totalLen = 0.058 + e * 0.074;
    const ds = totalLen / segsV;
    // How much the front portion lifts to clear the lower teeth/lip as it extends
    const lift = smoothstep(0.05, 0.35, e);

    let cx = 0;
    let cy = ROOT_Y;
    let cz = ROOT_Z;
    let pitch = 0.18 + lift * 0.32; // positive = tilts upward (+Y) as it advances (+Z)

    spX[0] = cx;
    spY[0] = cy;
    spZ[0] = cz;

    for (let iv = 1; iv <= segsV; iv++) {
      const v = iv / segsV;
      const hh = halfH(v);

      // Smoothly steer pitch:
      //  - inside mouth (cz < 0.098): level when retracted, rising smoothly toward lip when extending
      //  - crossing teeth/lip (0.098..0.129): glide horizontally above lower teeth & lip
      //  - past outer lower lip (cz > 0.129): drape/curl downward strictly outside the chin
      let targetPitch: number;
      if (e <= 0.05 || cz < 0.096) {
        const goalY = ROOT_Y + 0.009 * v + lift * (LIP_CROSS_Y + hh + 0.001 - (ROOT_Y + 0.009 * v));
        const remZ = Math.max(0.014, 0.102 - cz);
        targetPitch = Math.atan2(goalY - cy, remZ);
        targetPitch = Math.max(-0.25, Math.min(0.62, targetPitch));
      } else if (cz < 0.128) {
        targetPitch = -0.06;
      } else {
        const outT = smoothstep(0.126, 0.144, cz);
        targetPitch = -0.45 - curl * 1.15 * outT;
      }
      pitch += (targetPitch - pitch) * 0.68;

      const wagMask = smoothstep(0.35, 1.0, v) * (0.25 + 0.75 * lift);
      const yaw = wag * 0.42 * wagMask + Math.sin(v * 5.0) * quiver * 2.2 * wagMask;

      const cp = Math.cos(pitch);
      cx += Math.sin(yaw) * cp * ds;
      cy += Math.sin(pitch) * ds + quiver * 0.35 * wagMask * Math.sin(v * 7.0);
      cz += Math.cos(yaw) * cp * ds;

      // Hard anatomical clearance constraints (mandible-local):
      if (cz <= 0.096) {
        // Stay cleanly on/above mouth floor & inside lower dental arch width
        cy = Math.max(ROOT_Y - 0.004 + hh, cy);
      } else if (cz <= 0.129) {
        // Strictly above lower teeth & lower lip rim while crossing
        cy = Math.max(LIP_CROSS_Y + hh, cy);
      } else if (cy < MOUTH_LINE_Y + 0.004) {
        // Strictly OUTSIDE the solid lower lip & chin surface when hanging down!
        const minZ = skullFrontZ(cx, cy) + hh + 0.0055;
        if (cz < minZ) cz = minZ;
      }
      // Keep laterally inside the mouth corners while crossing
      const maxX = Math.max(0.008, MOUTH_HALF_W - halfW(v) - 0.004);
      cx = Math.max(-maxX, Math.min(maxX, cx));

      spX[iv] = cx;
      spY[iv] = cy;
      spZ[iv] = cz;
    }

    // Sweep oriented elliptical cross-sections with a dorsal median groove
    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      const hw = halfW(v);
      const hh = halfH(v);

      const p0 = Math.max(0, iv - 1);
      const p1 = Math.min(segsV, iv + 1);
      let tx = spX[p1] - spX[p0];
      let ty = spY[p1] - spY[p0];
      let tz = spZ[p1] - spZ[p0];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;

      // Right vector = normalize(worldUp x tangent) so +ca points toward +X when tangent is +Z
      let rx = tz;
      let ry = 0;
      let rz = -tx;
      const rl = Math.hypot(rx, rz) || 1;
      rx /= rl;
      rz /= rl;

      // Local up = tangent x right
      const ux = ty * rz - tz * ry;
      const uy = tz * rx - tx * rz;
      const uz = tx * ry - ty * rx;

      for (let ir = 0; ir <= segsR; ir++) {
        const ang = (ir / segsR) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const groove =
          sa > 0 ? 0.3 * Math.exp(-Math.pow(ca / 0.24, 2)) * sa * Math.sin(v * Math.PI) : 0;
        const lx = ca * hw;
        const ly = sa * hh * (1 - groove);
        const k = (iv * ringStride + ir) * 3;
        pos[k] = spX[iv] + rx * lx + ux * ly;
        pos[k + 1] = spY[iv] + ry * lx + uy * ly;
        pos[k + 2] = spZ[iv] + rz * lx + uz * ly;
      }
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };

  update(0, 0.2, 0, 0);
  return { mesh, mat, update };
}

export function createAmenaModel(tex: TexturePack): AmenaRig {
  const root = new THREE.Group();
  root.name = 'Amena';

  const body = new THREE.Group();
  body.scale.set(1.04, 1.12, 1.04); // tall, gaunt silhouette
  root.add(body);

  // Cheap Lambert materials on matte surfaces for crisp mobile FPS
  const shroudMat = new THREE.MeshLambertMaterial({
    map: tex.amenaShroud,
    color: 0xd0d1ca,
    emissive: new THREE.Color(0x180e10),
    emissiveIntensity: 0.5,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });

  const veilMat = new THREE.MeshLambertMaterial({
    map: tex.amenaVeil,
    color: 0xcbc7bc,
    emissive: new THREE.Color(0x110e12),
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const mantleMat = new THREE.MeshLambertMaterial({
    map: tex.amenaVeil,
    color: 0xbab4a8,
    emissive: new THREE.Color(0x120d10),
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });

  const skinMat = new THREE.MeshLambertMaterial({
    color: 0x98a49a,
    emissive: new THREE.Color(0x101414),
    emissiveIntensity: 0.22,
    transparent: false,
    opacity: 1,
  });

  const faceMat = new THREE.MeshLambertMaterial({
    map: tex.amenaFace,
    vertexColors: true,
    emissive: new THREE.Color(0x1f1215),
    emissiveIntensity: 0.6,
    transparent: false,
    opacity: 1,
  });

  const hairMat = new THREE.MeshLambertMaterial({
    color: 0x09070b,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });

  const boneMat = new THREE.MeshLambertMaterial({
    color: 0xc8c0aa,
    emissive: new THREE.Color(0x140f0c),
    emissiveIntensity: 0.22,
    transparent: false,
    opacity: 1,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d46,
    roughness: 0.3,
    metalness: 0.85,
    emissive: new THREE.Color(0x3a2608),
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 1,
  });

  const clawMat = new THREE.MeshBasicMaterial({
    color: 0x160708,
    transparent: false,
    opacity: 1,
  });

  const tendonMat = new THREE.MeshBasicMaterial({
    color: 0x4e090d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const voidHemMat = new THREE.MeshBasicMaterial({
    color: 0x030304,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });

  const toothMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: new THREE.Color(0x1e170e),
    emissiveIntensity: 0.42,
    transparent: false,
    opacity: 1,
  });

  const gumMat = new THREE.MeshLambertMaterial({
    color: 0x42141b,
    emissive: new THREE.Color(0x1c0609),
    emissiveIntensity: 0.45,
    transparent: false,
    opacity: 1,
  });

  const eyeMat = new THREE.MeshBasicMaterial({
    map: tex.amenaEye,
    color: 0xc9c3b4,
    transparent: false,
    opacity: 1,
  });

  const handleMat = new THREE.MeshLambertMaterial({
    color: 0x2b190e,
    transparent: true,
    opacity: 1,
  });

  const fadeMats: THREE.Material[] = [
    shroudMat,
    veilMat,
    mantleMat,
    skinMat,
    faceMat,
    hairMat,
    boneMat,
    brassMat,
    clawMat,
    tendonMat,
    voidHemMat,
    toothMat,
    gumMat,
    handleMat,
  ];

  // ==================== 1. SCULPTED PLEATED BURIAL GOWN ====================
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.42, 0.2),
    new THREE.Vector2(0.37, 0.34),
    new THREE.Vector2(0.3, 0.66),
    new THREE.Vector2(0.24, 0.98),
    new THREE.Vector2(0.19, 1.24),
    new THREE.Vector2(0.22, 1.44),
    new THREE.Vector2(0.15, 1.56),
    new THREE.Vector2(0.068, 1.6),
  ];
  const gownGeo = new THREE.LatheGeometry(profile, 22);
  const pos = gownGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const lower = Math.max(0, 1 - y / 1.55);
    const pleat =
      1 + Math.sin(ang * 9 + y * 2.2) * 0.065 * lower + Math.cos(ang * 5) * 0.04 * lower;
    if (y < 0.27) {
      y += Math.sin(ang * 11) * 0.036 + Math.cos(ang * 7) * 0.022;
    }
    pos.setXYZ(i, x * pleat * 1.02, y, z * pleat * (r > 0.09 ? 0.78 : 1));
  }
  gownGeo.computeVertexNormals();
  body.add(new THREE.Mesh(gownGeo, shroudMat));

  // Inner dark shadow cap inside hem
  const voidHem = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), voidHemMat);
  voidHem.rotation.x = -Math.PI / 2;
  voidHem.position.y = 0.22;
  body.add(voidHem);

  // Gaunt hunched shoulders sitting cleanly on top of gown
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), shroudMat);
  shoulders.scale.set(1.24, 0.36, 0.64);
  shoulders.position.set(0, 1.5, 0.0);
  body.add(shoulders);

  // Thin elongated neck seated firmly inside gown collar
  // Neck stops BELOW the mouth so it can never show through the open jaw (nothing is shadowed in this scene)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.062, 0.15, 10), skinMat);
  neck.position.set(0, 1.575, 0.012);
  neck.rotation.x = 0.1;
  body.add(neck);

  // Exact outer (x, z) surface evaluator matching gownGeo's profile, pleats & Z flattening
  const sampleGownSurface = (y: number, angle: number, pad = 0.018): THREE.Vector3 => {
    let r = profile[profile.length - 1].x;
    for (let i = 0; i < profile.length - 1; i++) {
      const a = profile[i];
      const b = profile[i + 1];
      if (y >= a.y && y <= b.y) {
        const t = (y - a.y) / Math.max(0.0001, b.y - a.y);
        r = a.x + (b.x - a.x) * t;
        break;
      }
    }
    const lower = Math.max(0, 1 - y / 1.55);
    const pleat =
      1 + Math.sin(angle * 9 + y * 2.2) * 0.065 * lower + Math.cos(angle * 5) * 0.04 * lower;
    const bx = Math.cos(angle) * r * pleat * 1.02;
    const bz = Math.sin(angle) * r * pleat * (r > 0.09 ? 0.78 : 1);
    const len = Math.hypot(bx, bz) || 1;
    // Push strictly outward along radial normal by pad so nothing ever clips into cloth
    return new THREE.Vector3(bx + (bx / len) * pad, y, bz + (bz / len) * pad);
  };

  // Continuous closed-loop antique rosary necklace wrapping around neck & draping flush down chest
  const necklaceCordMat = new THREE.MeshLambertMaterial({
    color: 0x261d14,
    transparent: true,
    opacity: 1,
  });
  fadeMats.push(necklaceCordMat);

  const neckLoopPts: THREE.Vector3[] = [];
  const loopSteps = 28;
  for (let i = 0; i < loopSteps; i++) {
    const u = i / loopSteps; // 0 = front apex (+Z, angle=+PI/2), 0.5 = nape (-Z, angle=-PI/2)
    const ang = Math.PI * 0.5 + u * Math.PI * 2;
    // Front factor: 1 at sternum (+Z), 0 at sides/back
    const frontness = Math.pow(Math.max(0, Math.sin(ang)), 1.6);
    const y = 1.578 - frontness * 0.185; // high at back of neck (1.578) -> drapes to sternum (1.393)
    // Extra clearance over hunched shoulders at the sides & over pleated chest at the front
    const pad = 0.022 + frontness * 0.014;
    const pt = sampleGownSurface(y, ang, pad);
    // Keep rear of loop cleanly outside the neck cylinder (neck sits at z~0.035, r~0.064)
    if (pt.z < -0.02 && Math.abs(pt.x) < 0.09) {
      pt.y = 1.585;
      pt.z = Math.min(pt.z, -0.095);
    }
    neckLoopPts.push(pt);
  }
  const neckCurve = new THREE.CatmullRomCurve3(neckLoopPts, true, 'catmullrom', 0.45);
  const cordGeo = new THREE.TubeGeometry(neckCurve, 44, 0.0042, 5, true);
  body.add(new THREE.Mesh(cordGeo, necklaceCordMat));

  // String 20 evenly-spaced antique bone rosary beads DIRECTLY along the loop curve
  const boneGeoms: THREE.BufferGeometry[] = [];
  const beadCount = 20;
  for (let b = 0; b < beadCount; b++) {
    const p = neckCurve.getPointAt(b / beadCount);
    const isFrontCenter = b === 0;
    const g = new THREE.SphereGeometry(isFrontCenter ? 0.012 : 0.0085, 6, 5);
    g.translate(p.x, p.y, p.z);
    boneGeoms.push(g);
  }

  // Drop cord linking bottom apex bead straight down to the bail ring & brass cross
  const apexPt = neckCurve.getPointAt(0);
  const bailY = apexPt.y - 0.042;
  const crossTopZ = Math.max(apexPt.z, sampleGownSurface(bailY, Math.PI * 0.5, 0.036).z);
  const dropCurve = new THREE.CatmullRomCurve3([
    apexPt.clone(),
    new THREE.Vector3(0, (apexPt.y + bailY) * 0.5, (apexPt.z + crossTopZ) * 0.5 + 0.004),
    new THREE.Vector3(0, bailY, crossTopZ),
  ]);
  body.add(new THREE.Mesh(new THREE.TubeGeometry(dropCurve, 6, 0.0042, 5, false), necklaceCordMat));

  // Two tiny drop beads threaded on the drop cord
  const dropMid = dropCurve.getPointAt(0.5);
  const dropBead = new THREE.SphereGeometry(0.0082, 6, 5);
  dropBead.translate(dropMid.x, dropMid.y, dropMid.z);
  boneGeoms.push(dropBead);

  const mergedBoneGeo = BufferGeometryUtils.mergeGeometries(boneGeoms, false);
  for (const g of boneGeoms) g.dispose();
  if (mergedBoneGeo) body.add(new THREE.Mesh(mergedBoneGeo, boneMat));

  // Connected antique tarnished brass cross pendant hanging flush off the bail ring
  const crossGroup = new THREE.Group();
  crossGroup.position.set(0, bailY - 0.004, crossTopZ + 0.004);
  crossGroup.rotation.z = 0.07; // slight eerie tilt
  crossGroup.rotation.x = 0.08; // rests flush along upper sternum slope

  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 5, 10), brassMat);
  bail.position.set(0, -0.002, 0);
  crossGroup.add(bail);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.118, 0.011), brassMat);
  crossV.position.set(0, -0.068, 0);
  crossGroup.add(crossV);

  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.015, 0.011), brassMat);
  crossH.position.set(0, -0.044, 0);
  crossGroup.add(crossH);

  // Small center medallion/rivet connecting vertical & horizontal bars cleanly
  const crossCore = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), brassMat);
  crossCore.scale.set(1, 1, 0.72);
  crossCore.position.set(0, -0.044, 0.004);
  crossGroup.add(crossCore);

  body.add(crossGroup);

  // Limp pale ankles & feet dangling well above floor
  for (const sx of [-1, 1]) {
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.16, 7), skinMat);
    ankle.position.set(sx * 0.078, 0.15, 0.015);
    body.add(ankle);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.032, 0.12), skinMat);
    foot.position.set(sx * 0.078, 0.06, 0.055);
    foot.rotation.x = 0.42;
    body.add(foot);
  }

  // ==================== 2. SEAMLESS LAYERED CAPES & BACK HAIR (ZERO CLIPPING!) ====================
  // Layer ordering from gown outward to rear (-Z):
  //   gown back (z ≈ -0.14..-0.32) -> backHair (z = -0.16..-0.34, shorter) -> main cape (z = -0.20..-0.50) -> shoulder mantle (z = -0.23..-0.40)

  // Flowing dark rear hair sheet attached to BODY behind neck, stops at mid-back (y = 1.62 -> 0.96)
  // Strictly INSIDE the main cape (no black hair poking through white cape!)
  const backHairGeo = makeFlowingCape({
    topY: 0,
    length: 0.66,
    topHalfW: 0.135,
    botHalfW: 0.21,
    topBackZ: -0.14,
    botBackZ: -0.26,
    wrapCurveTop: 0.05,
    wrapCurveBot: 0.04,
    pleatAmp: 0.016,
    raggedAmp: 0.09,
    seed: 1.7,
    cols: 10,
    rows: 7,
  });
  const backHairPivot = new THREE.Group();
  backHairPivot.position.set(0, 1.65, -0.02);
  backHairPivot.add(new THREE.Mesh(backHairGeo, hairMat));
  body.add(backHairPivot);

  // Seamless primary burial shroud cape anchored right along shoulder ridge (pivot y=1.52)
  const capeGeo = makeFlowingCape({
    topY: 0,
    length: 1.24,
    topHalfW: 0.26,
    botHalfW: 0.56,
    topBackZ: -0.175,
    botBackZ: -0.52,
    wrapCurveTop: 0.09,
    wrapCurveBot: 0.16,
    pleatAmp: 0.032,
    raggedAmp: 0.12,
    seed: 0.4,
    cols: 16,
    rows: 10,
  });
  const veil = new THREE.Mesh(capeGeo, veilMat);
  veil.position.set(0, 1.52, 0.0);
  body.add(veil);

  // Secondary layered translucent shoulder mantle strictly OUTSIDE main cape (adds authentic draped depth!)
  const mantleGeo = makeFlowingCape({
    topY: 0,
    length: 0.58,
    topHalfW: 0.28,
    botHalfW: 0.44,
    topBackZ: -0.21,
    botBackZ: -0.44,
    wrapCurveTop: 0.1,
    wrapCurveBot: 0.14,
    pleatAmp: 0.022,
    raggedAmp: 0.075,
    seed: 2.9,
    cols: 12,
    rows: 6,
  });
  const mantle = new THREE.Mesh(mantleGeo, mantleMat);
  mantle.position.set(0, 1.53, 0.0);
  body.add(mantle);

  // Ground mist & subtle crimson underglow sprites
  const mistMat = new THREE.SpriteMaterial({
    map: tex.mistSprite,
    color: 0x9db7c8,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const mist = new THREE.Sprite(mistMat);
  mist.position.set(0, 0.22, 0.05);
  mist.scale.set(1.75, 0.65, 1);
  body.add(mist);
  fadeMats.push(mistMat);

  const underGlowMat = new THREE.SpriteMaterial({
    map: tex.glowSprite,
    color: 0x8a1a12,
    transparent: true,
    opacity: 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underGlow = new THREE.Sprite(underGlowMat);
  underGlow.position.set(0, 0.45, 0.12);
  underGlow.scale.set(1.15, 1.5, 1);
  body.add(underGlow);
  fadeMats.push(underGlowMat);

  // ==================== 3. HEAD, PROPERLY ORIENTED HAIR CAP, HOOD & FACE ====================
  const head = new THREE.Group();
  head.position.set(0, 1.77, 0.068);
  body.add(head);

  // Single continuous vertex-weighted sculpted skull (sealed mouth corners, organic cheek stretch!)
  const deformSkull = buildDeformableSkull();
  const skull = new THREE.Mesh(deformSkull.geo, faceMat);
  head.add(skull);

  // Solid hair cap covering top, BACK (-Z, phi = 1.5*PI), and BOTH sides — opening faces +Z!
  // NO rotateY! (rotateY(PI/2) previously rotated the cap sideways over her cheek!)
  const capGeo = new THREE.SphereGeometry(
    0.145,
    20,
    14,
    Math.PI * 0.84, // right temple (+X, slightly forward)
    Math.PI * 1.32, // sweeps through back (-Z) around to left temple (-X, slightly forward)
    0,
    Math.PI * 0.72
  );
  capGeo.scale(0.92, 1.29, 1.04); // strictly outside skull ellipsoid everywhere
  const hairCap = new THREE.Mesh(capGeo, hairMat);
  hairCap.position.set(0, SKULL_CY + 0.008, -0.006);
  head.add(hairCap);

  // Upper hair crown scalp arc covering forehead hairline cleanly without blocking eyes
  const fringeGeo = new THREE.SphereGeometry(
    0.145,
    14,
    6,
    Math.PI * 0.14,
    Math.PI * 0.72,
    0,
    Math.PI * 0.25
  );
  fringeGeo.scale(0.92, 1.29, 1.04);
  const fringe = new THREE.Mesh(fringeGeo, hairMat);
  fringe.position.set(0, SKULL_CY + 0.008, -0.006);
  head.add(fringe);

  // Shroud hood strictly outside hairCap, framing face & hair symmetrically (NO rotateY!)
  const hoodGeo = new THREE.SphereGeometry(
    0.145,
    18,
    12,
    Math.PI * 0.9, // right temple edge
    Math.PI * 1.2, // sweeps strictly behind back (-Z) to left temple edge
    0,
    Math.PI * 0.68
  );
  hoodGeo.scale(1.03, 1.36, 1.15); // strictly outside hairCap at every angle
  const hood = new THREE.Mesh(hoodGeo, shroudMat);
  hood.position.set(0, SKULL_CY + 0.012, -0.014);
  head.add(hood);

  // Smooth continuous left & right side hair curtains (zero floating strips or bald gaps!)
  const sideHairGeoms: THREE.BufferGeometry[] = [makeSideCurtain(-1), makeSideCurtain(1)];
  const mergedHairGeo =
    BufferGeometryUtils.mergeGeometries(sideHairGeoms, false) || new THREE.BufferGeometry();
  for (const g of sideHairGeoms) g.dispose();
  mergedHairGeo.computeBoundingSphere();
  const hairMesh = new THREE.Mesh(mergedHairGeo, hairMat);
  head.add(hairMesh);
  const hairStrands: THREE.Mesh[] = [hairMesh];

  // ---------- Mouth interior: strictly-inside dark oral cavity, palate & throat ----------
  const cavityMat = new THREE.MeshBasicMaterial({
    color: 0x160408,
    side: THREE.BackSide,
    transparent: false,
    opacity: 1,
  });
  fadeMats.push(cavityMat);
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), cavityMat);
  // Snugly inside the skull (even behind sculpted eye sockets) so it can never clip outward
  cavity.scale.set(SKULL_RX * 0.84, SKULL_RY * 0.82, SKULL_RZ * 0.78);
  cavity.position.set(0, SKULL_CY - 0.008, -0.016);
  head.add(cavity);
  const mouthVoid = cavity;

  // Palate (roof of mouth) — seated strictly behind upper dental arch (never pokes through upper lip!)
  const palateMat = new THREE.MeshLambertMaterial({
    color: 0x3e131a,
    emissive: new THREE.Color(0x20060a),
    emissiveIntensity: 0.45,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });
  fadeMats.push(palateMat);
  const palate = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), palateMat);
  palate.scale.set(0.031, 0.009, 0.044);
  palate.position.set(0, MOUTH_LINE_Y + 0.016, 0.052);
  head.add(palate);

  // Dark throat tube receding toward the back of the oral cavity
  const throatMat = new THREE.MeshBasicMaterial({
    color: 0x070104,
    side: THREE.BackSide,
    transparent: false,
    opacity: 1,
  });
  fadeMats.push(throatMat);
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.1, 10, 1, true), throatMat);
  throat.rotation.x = Math.PI / 2;
  throat.position.set(0, MOUTH_LINE_Y - 0.002, -0.018);
  head.add(throat);

  // ---------- Real eyes: textured eyeballs sunk in the sculpted sockets, heavy dead lids ----------
  const lidMat = new THREE.MeshLambertMaterial({
    color: 0x6a646a,
    emissive: new THREE.Color(0x0a0808),
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 1,
  });
  const lashMat = new THREE.MeshBasicMaterial({ color: 0x0c0506, transparent: true, opacity: 1 });
  fadeMats.push(lidMat, lashMat);
  const eyeBallGeo = new THREE.SphereGeometry(0.0155, 24, 18);
  const upperLidGeo = new THREE.SphereGeometry(0.0172, 24, 10, 0, Math.PI * 2, 0, 1.2);
  const lowerLidGeo = new THREE.SphereGeometry(0.0172, 24, 8, 0, Math.PI * 2, 2.38, Math.PI - 2.38);
  const upperLashGeo = new THREE.TorusGeometry(0.0172 * Math.sin(1.2), 0.00075, 4, 28);
  upperLashGeo.rotateX(Math.PI / 2);
  upperLashGeo.translate(0, 0.0172 * Math.cos(1.2), 0);
  const eyes: { rig: THREE.Group; ball: THREE.Mesh }[] = [];
  for (const sx of [-1, 1]) {
    const ex = sx * EYE_X;
    const rig = new THREE.Group();
    rig.position.set(ex, EYE_Y, skullFrontZ(ex, EYE_Y) - 0.0015);
    head.add(rig);

    const ball = new THREE.Mesh(eyeBallGeo, eyeMat);
    rig.add(ball);

    // Heavy upper lid, slanted so the inner corner droops (menacing, half-dead stare)
    const upper = new THREE.Group();
    upper.rotation.z = sx * 0.2;
    upper.add(new THREE.Mesh(upperLidGeo, lidMat), new THREE.Mesh(upperLashGeo, lashMat));
    rig.add(upper);

    const lower = new THREE.Mesh(lowerLidGeo, lidMat);
    lower.rotation.z = sx * 0.06;
    rig.add(lower);

    eyes.push({ rig, ball });
  }

  // Eye tracking: the eyes always follow the target (the player)
  const gazeTarget = new THREE.Vector3(0, 1.6, 6);
  const gazeLocal = new THREE.Vector3();
  const updateGaze = () => {
    for (const e of eyes) {
      gazeLocal.copy(gazeTarget);
      head.worldToLocal(gazeLocal);
      const dx = gazeLocal.x - e.rig.position.x;
      const dy = gazeLocal.y - e.rig.position.y;
      const dz = gazeLocal.z - e.rig.position.z;
      const yaw = THREE.MathUtils.clamp(Math.atan2(dx, Math.max(0.05, dz)), -0.5, 0.5);
      const pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, Math.max(0.05, dz))), -0.3, 0.35);
      e.ball.rotation.set(-pitch, yaw, 0, 'YXZ');
    }
  };

  // ---------- Pinched nose: dark nostrils ----------
  const nostrilMat = new THREE.MeshBasicMaterial({ color: 0x050203, transparent: true, opacity: 1 });
  fadeMats.push(nostrilMat);
  for (const sx of [-1, 1]) {
    const nx = sx * 0.0098;
    const ny = 0.0078;
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), nostrilMat);
    nostril.scale.set(0.0045, 0.0028, 0.004);
    nostril.position.set(nx, ny, skullFrontZ(nx, ny) - 0.0006);
    nostril.rotation.z = sx * -0.5;
    head.add(nostril);
  }

  // ---------- Curved dental arches (gums + realistically shaped crooked teeth) ----------
  // Seated strictly behind the sculpted lip rolls so teeth stay enclosed when the mouth is closed.
  const hash = (n: number) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const archZUp = (x: number): number => {
    const s = x / MOUTH_HALF_W;
    return skullFrontZ(x, MOUTH_LINE_Y) - 0.012 - s * s * 0.007;
  };
  const archZLow = (x: number): number => archZUp(x) - 0.0034; // natural slight overbite (zero collision)

  const makeGumArch = (zFn: (x: number) => number, yBase: number, r: number, span: number, zBack = 0.0018) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const x = (-1 + (2 * i) / 12) * span;
      pts.push(new THREE.Vector3(x, yBase + (yBase > MOUTH_LINE_Y ? 0.001 : -0.001) * (x / span) ** 2, zFn(x) - zBack));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, r, 6, false);
  };

  /** Single tapered realistic tooth (wider side-to-side, flattened front-to-back, darkened near gum root). */
  const makeToothGeo = (
    x: number,
    rootY: number,
    z: number,
    w: number,
    h: number,
    d: number,
    isUpper: boolean,
    tiltZ: number,
    tiltX: number,
    stain: number
  ): THREE.BufferGeometry => {
    const g = new THREE.BoxGeometry(w, h, d, 1, 2, 1);
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const py = p.getY(i); // -h/2 .. +h/2
      // t = 0 at gum root, 1 at biting tip
      const t = isUpper ? (h * 0.5 - py) / h : (py + h * 0.5) / h;
      const taperW = 1 - t * 0.2;
      const taperD = 1 - t * 0.42;
      p.setX(i, p.getX(i) * taperW);
      p.setZ(i, p.getZ(i) * taperD);
      // Darker yellow-brown necrotic staining near the gum root, yellowed ivory at tip
      const lum = (0.48 + 0.52 * t) * stain;
      c[i * 3] = lum * 0.86;
      c[i * 3 + 1] = lum * 0.78;
      c[i * 3 + 2] = lum * 0.58;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.rotateX(tiltX);
    g.rotateZ(tiltZ);
    // Align tooth tangent along the curved dental arch
    const yaw = -Math.atan2(x, 0.095);
    g.rotateY(yaw);
    g.translate(x, isUpper ? rootY - h * 0.48 : rootY + h * 0.48, z);
    g.computeVertexNormals();
    return g;
  };

  // Upper gum ridge + upper teeth (parented to head; subtle snarl lift matches upper lip!)
  const upperJaw = new THREE.Group();
  head.add(upperJaw);
  upperJaw.add(new THREE.Mesh(makeGumArch(archZUp, MOUTH_LINE_Y + 0.0088, 0.0042, 0.032), gumMat));

  const upGeoms: THREE.BufferGeometry[] = [];
  const skipUp = new Set([3]); // single unsettling missing lateral incisor gap
  for (let i = 0; i < 10; i++) {
    if (skipUp.has(i)) continue;
    const x = (i - 4.5) * 0.0061; // spans +-0.0275 m, cleanly inside +-0.041 m mouth
    const distC = Math.abs(i - 4.5);
    const isCentral = distC < 1;
    const isCanine = distC > 2 && distC < 3;
    const w = isCentral ? 0.0056 : isCanine ? 0.005 : 0.0046;
    const baseH = isCentral ? 0.0098 : isCanine ? 0.0108 : 0.0082;
    const h = baseH * (0.82 + hash(i + 1) * 0.28);
    const rootY = mouthSlitY(x) + 0.0074;
    const z = archZUp(x) + (hash(i + 7) - 0.5) * 0.0012;
    upGeoms.push(
      makeToothGeo(
        x,
        rootY,
        z,
        w,
        h,
        0.0034,
        true,
        (hash(i + 3) - 0.5) * 0.16,
        (hash(i + 5) - 0.5) * 0.1,
        0.78 + hash(i + 11) * 0.22
      )
    );
  }
  const upTeeth = BufferGeometryUtils.mergeGeometries(upGeoms, false);
  for (const g of upGeoms) g.dispose();
  if (upTeeth) upperJaw.add(new THREE.Mesh(upTeeth, toothMat));

  // ---------- Articulated lower jaw (carries lower gums, lower teeth, floor & tongue) ----------
  const jaw = new THREE.Group();
  jaw.position.set(JAW_PIVOT.x, JAW_PIVOT.y, JAW_PIVOT.z);
  head.add(jaw);
  // Child group authored in head-rest coordinates (cancels JAW_PIVOT offset)
  const mandible = new THREE.Group();
  mandible.position.set(-JAW_PIVOT.x, -JAW_PIVOT.y, -JAW_PIVOT.z);
  jaw.add(mandible);

  // Dark inner mouth floor sealing beneath the tongue so looking down into the mouth stays solid & dark
  const floorMat = new THREE.MeshBasicMaterial({
    color: 0x160407,
    transparent: false,
    opacity: 1,
  });
  fadeMats.push(floorMat);
  const mouthFloor = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), floorMat);
  mouthFloor.scale.set(0.03, 0.011, 0.038);
  mouthFloor.position.set(0, MOUTH_LINE_Y - 0.026, 0.048);
  mandible.add(mouthFloor);

  mandible.add(new THREE.Mesh(makeGumArch(archZLow, MOUTH_LINE_Y - 0.0088, 0.0036, 0.029, 0.0032), gumMat));

  const lowGeoms: THREE.BufferGeometry[] = [];
  const skipLow = new Set([6]); // asymmetric missing lower tooth
  for (let i = 0; i < 8; i++) {
    if (skipLow.has(i)) continue;
    const x = (i - 3.5) * 0.0065; // spans +-0.0228 m
    const w = 0.0048;
    const h = (0.0074 + hash(i + 21) * 0.0022) * (i === 2 ? 0.72 : 1); // chipped tooth
    const rootY = mouthSlitY(x) - 0.0078;
    const z = archZLow(x) + (hash(i + 27) - 0.5) * 0.001;
    lowGeoms.push(
      makeToothGeo(
        x,
        rootY,
        z,
        w,
        h,
        0.003,
        false,
        (hash(i + 13) - 0.5) * 0.18,
        (hash(i + 17) - 0.5) * 0.1,
        0.74 + hash(i + 31) * 0.24
      )
    );
  }
  const lowTeeth = BufferGeometryUtils.mergeGeometries(lowGeoms, false);
  for (const g of lowGeoms) g.dispose();
  if (lowTeeth) mandible.add(new THREE.Mesh(lowTeeth, toothMat));

  // Articulated, tapered, median-grooved curved tongue (never stabs through chin or teeth!)
  const tongue = buildArticulatedTongue();
  fadeMats.push(tongue.mat);
  mandible.add(tongue.mesh);

  // Delicate dark-crimson saliva/flesh strands anchored strictly inside the outer mouth corners
  // (2 per side at inner-lip rim slots 1,2 and 8,9 — front teeth & tongue remain completely clear!)
  const strandSlots = [1, 2, 8, 9];
  const tendonAnchors = strandSlots.map((slot, si) => {
    const r = si % 2 === 0 ? 0.0011 : 0.0008;
    const td = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, 1, 4), tendonMat);
    td.visible = false;
    head.add(td);
    return { td, upIdx: deformSkull.upperLipIdx[slot], loIdx: deformSkull.lowerLipIdx[slot] };
  });

  const tmpTop = new THREE.Vector3();
  const tmpBot = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  // ==================== 4. TRUE ARTICULATED ARMS ====================
  const buildArm = (side: -1 | 1): { arm: THREE.Group; elbow: THREE.Group; hand: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3, 1.47, 0.02);

    arm.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), shroudMat));

    const upperLen = 0.38;
    const sleeveGeo = new THREE.CylinderGeometry(0.062, 0.115, upperLen, 9, 1, true);
    sleeveGeo.translate(0, -upperLen * 0.5, 0);
    arm.add(new THREE.Mesh(sleeveGeo, shroudMat));

    const elbow = new THREE.Group();
    elbow.position.set(0, -upperLen, 0);
    arm.add(elbow);

    elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), boneMat));

    const foreLen = 0.38;
    const foreGeo = new THREE.CylinderGeometry(0.024, 0.019, foreLen, 7);
    foreGeo.translate(0, -foreLen * 0.5, 0);
    elbow.add(new THREE.Mesh(foreGeo, skinMat));

    const hand = new THREE.Group();
    hand.position.set(0, -foreLen, 0);
    elbow.add(hand);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.072, 0.02), skinMat);
    palm.position.y = -0.036;
    hand.add(palm);

    const fGeoms: THREE.BufferGeometry[] = [];
    const cGeoms: THREE.BufferGeometry[] = [];
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpE = new THREE.Euler();
    const unitV = new THREE.Vector3(1, 1, 1);

    for (let f = 0; f < 5; f++) {
      const fx = (f - 2) * 0.0125;
      const len = f === 0 ? 0.085 : 0.125 + (f === 2 ? 0.03 : 0);
      const fg = new THREE.ConeGeometry(0.0054, len, 4);
      tmpE.set(Math.PI - 0.35 - (f % 2) * 0.16, 0, (f - 2) * 0.12 * side);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(new THREE.Vector3(fx, -0.072 - len * 0.42, 0.014), tmpQ, unitV);
      fg.applyMatrix4(tmpM);
      fGeoms.push(fg);

      const cg = new THREE.ConeGeometry(0.0034, 0.038, 4);
      tmpE.set(Math.PI - 0.24 - (f % 2) * 0.14, 0, (f - 2) * 0.14 * side);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(
        new THREE.Vector3(fx + (f - 2) * 0.006, -0.072 - len * 0.88, 0.034),
        tmpQ,
        unitV
      );
      cg.applyMatrix4(tmpM);
      cGeoms.push(cg);
    }

    const mergedF = BufferGeometryUtils.mergeGeometries(fGeoms, false);
    const mergedC = BufferGeometryUtils.mergeGeometries(cGeoms, false);
    for (const g of fGeoms) g.dispose();
    for (const g of cGeoms) g.dispose();
    if (mergedF) hand.add(new THREE.Mesh(mergedF, skinMat));
    if (mergedC) hand.add(new THREE.Mesh(mergedC, clawMat));

    return { arm, elbow, hand };
  };

  const left = buildArm(-1);
  const right = buildArm(1);
  body.add(left.arm);
  body.add(right.arm);

  // ==================== 5. BRASS HANDBELL ====================
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, -0.048, 0.032);
  right.hand.add(bellPivot);

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.0095, 0.1, 7), handleMat);
  handle.position.y = 0.01;
  bellPivot.add(handle);

  const bellCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.066, 0.105, 12, 1, true),
    brassMat
  );
  bellCup.position.y = -0.078;
  bellPivot.add(bellCup);

  const bellCap = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), brassMat);
  bellCap.position.y = -0.026;
  bellPivot.add(bellCap);

  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), brassMat);
  clapper.position.y = -0.13;
  bellPivot.add(clapper);

  // ==================== 6. SPECTRAL AURA / JUMPSCARE STROBE LIGHT ====================
  const auraLight = new THREE.PointLight(0xa8c8e4, 1.15, 4.4, 1.8);
  auraLight.position.set(0, 1.68, 0.65);
  root.add(auraLight);

  let twitchTimer = 1.5;
  let twitchOffset = 0;

  const alwaysTransparent = new Set<THREE.Material>([veilMat, mantleMat, mistMat, underGlowMat, tendonMat]);
  let masterAlpha = 1;
  const setOpacity = (alpha: number) => {
    const a = Math.max(0, Math.min(1, alpha));
    masterAlpha = a;
    for (const m of fadeMats) {
      const mat = m as THREE.MeshLambertMaterial;
      const targetOp =
        m === veilMat
          ? a * 0.9
          : m === mantleMat
          ? a * 0.82
          : m === tendonMat
          ? Math.min(mat.opacity, a)
          : a;
      mat.opacity = targetOp;
      const wantTrans = alwaysTransparent.has(m) || a < 0.999;
      if (mat.transparent !== wantTrans) {
        mat.transparent = wantTrans;
        mat.needsUpdate = true;
      }
    }
    auraLight.intensity = 1.15 * a;
    eyeMat.opacity = a;
    const wantEyeTrans = a < 0.999;
    if (eyeMat.transparent !== wantEyeTrans) {
      eyeMat.transparent = wantEyeTrans;
      eyeMat.needsUpdate = true;
    }
  };

  const skullPosArr = deformSkull.geo.getAttribute('position').array as Float32Array;
  const syncTendons = (open: number) => {
    const fade = smoothstep(0.18, 0.36, open);
    const vis = fade > 0.02 && masterAlpha > 0.02;
    tendonMat.opacity = fade * 0.78 * masterAlpha;
    if (!vis) {
      for (const a of tendonAnchors) a.td.visible = false;
      return;
    }
    for (const a of tendonAnchors) {
      const ui = a.upIdx * 3;
      const li = a.loIdx * 3;
      tmpTop.set(skullPosArr[ui], skullPosArr[ui + 1], skullPosArr[ui + 2]);
      tmpBot.set(skullPosArr[li], skullPosArr[li + 1], skullPosArr[li + 2]);
      tmpMid.addVectors(tmpTop, tmpBot).multiplyScalar(0.5);
      tmpDir.subVectors(tmpBot, tmpTop);
      const len = tmpDir.length();
      if (len < 0.004) {
        a.td.visible = false;
        continue;
      }
      a.td.visible = true;
      a.td.position.copy(tmpMid);
      const thin = Math.max(0.55, 1.15 - len * 8); // strands thin slightly as they stretch taut
      a.td.scale.set(thin, len, thin);
      a.td.quaternion.setFromUnitVectors(upVec, tmpDir.multiplyScalar(1 / len));
    }
  };

  // Smoothed jaw/snarl/tongue animation state
  let jawOpen = 0.03;
  let snarlAmt = 0;
  let tongueExt = 0;
  let tongueCurl = 0.2;
  let tongueWag = 0;

  const applyMouthPose = (open: number, snarl: number, ext: number, curl: number, wag: number, quiver: number) => {
    const pro = open * 0.011; // subtle realistic forward mandibular translation
    jaw.rotation.x = open;
    jaw.position.z = JAW_PIVOT.z + pro;
    upperJaw.position.y = snarl * 0.0018;
    deformSkull.update(open, snarl, pro);
    syncTendons(open);
    // Physically gate tongue protrusion on jaw clearance so it can never clip shut teeth!
    const maxExt = smoothstep(0.22, 0.38, open);
    tongue.update(Math.min(ext, maxExt), curl, wag, quiver);
  };

  const update = (
    dt: number,
    time: number,
    state: AmenaState,
    speed: number,
    bellShake: number,
    jumpscare: boolean,
    scareProgress = 0
  ) => {
    updateGaze();
    if (jumpscare) {
      const grab = Math.max(0, (scareProgress - 0.74) / 0.26);

      body.position.y = Math.sin(time * 58) * 0.025;
      body.rotation.x = 0.08 + grab * 0.12;
      body.rotation.z = Math.sin(time * 42) * 0.055;

      head.position.z = 0.074;
      head.rotation.z = Math.sin(time * 38) * 0.26 + (Math.random() - 0.5) * 0.12;
      head.rotation.x = -0.04 + Math.cos(time * 47) * 0.1;
      head.rotation.y = Math.sin(time * 31) * 0.12;

      // Unhinged scream: jaw smoothly rips wide & trembles, tongue rolls out over lower lip and quivers
      const scareOpen = 0.52 + grab * 0.06 + Math.sin(time * 42) * 0.045;
      jawOpen = THREE.MathUtils.lerp(jawOpen, scareOpen, Math.min(1, dt * 26));
      snarlAmt = THREE.MathUtils.lerp(snarlAmt, 0.95, Math.min(1, dt * 20));
      const targetExt = 0.68 + Math.sin(time * 9.5) * 0.14;
      tongueExt = THREE.MathUtils.lerp(tongueExt, targetExt, Math.min(1, dt * 14));
      tongueCurl = 0.65 + Math.sin(time * 11) * 0.22;
      tongueWag = Math.sin(time * 8.5) * 0.65;
      applyMouthPose(jawOpen, snarlAmt, tongueExt, tongueCurl, tongueWag, 0.0022 * Math.sin(time * 48));
      cavityMat.color.setHex(Math.sin(time * 30) > 0.2 ? 0x3c0407 : 0x160306);

      const lungePitch = -1.42 - grab * 0.26;
      const spreadZ = -0.26 - grab * 0.08;
      left.arm.rotation.set(lungePitch + Math.sin(time * 35) * 0.18, 0.22, spreadZ);
      left.elbow.rotation.set(-0.48 + Math.sin(time * 42) * 0.14, 0, -0.28);
      right.arm.rotation.set(lungePitch + Math.cos(time * 37) * 0.18, -0.22, -spreadZ);
      right.elbow.rotation.set(-0.48 + Math.cos(time * 42) * 0.14, 0, 0.28);
      bellPivot.rotation.z = Math.sin(time * 62) * 0.85;

      const flash = Math.sin(time * 54) > -0.1 ? 1 : 0.2;
      auraLight.position.set(Math.sin(time * 24) * 0.2, 1.48, 0.72);
      auraLight.intensity = 9.5 * flash;
      auraLight.color.setHex(Math.sin(time * 30) > 0.28 ? 0xff2216 : 0xeef6ff);

      eyeMat.color.setHex(Math.sin(time * 40) > 0.5 ? 0xff4030 : 0xffeee6);
      mist.material.opacity = 0.52;
      mist.scale.set(2.5, 1.0, 1);
      underGlowMat.opacity = 0.62;
      underGlowMat.color.setHex(0xff1e12);
      underGlow.scale.set(2.0, 2.6, 1);

      // Gentle backward billow so cape & hair stay strictly ordered behind gown!
      veil.rotation.x = 0.14 + Math.sin(time * 22) * 0.04;
      mantle.rotation.x = 0.18 + Math.cos(time * 24) * 0.045;
      backHairPivot.rotation.x = 0.08 + Math.sin(time * 20) * 0.03;
      hairMesh.rotation.set(0, 0, 0);
      return;
    }

    auraLight.position.set(0, 1.68, 0.65);

    twitchTimer -= dt;
    if (twitchTimer <= 0) {
      twitchTimer = state === 'chase' ? 0.35 + Math.random() * 0.45 : 1.8 + Math.random() * 3.0;
      twitchOffset = (Math.random() - 0.5) * (state === 'chase' ? 0.55 : 0.26);
    }
    twitchOffset *= Math.pow(0.04, dt);

    const isChase = state === 'chase';
    const isStalk = state === 'stalk' || state === 'intro' || state === 'search_wardrobe';

    body.position.y = 0.06 + Math.sin(time * (isChase ? 7.6 : 2.1)) * (isChase ? 0.055 : 0.032);
    body.rotation.x = THREE.MathUtils.lerp(
      body.rotation.x,
      isChase ? 0.28 : 0.04 + Math.min(0.1, speed * 0.035),
      dt * 6
    );
    body.rotation.z = Math.sin(time * (isChase ? 5.6 : 1.4)) * (isChase ? 0.075 : 0.025);

    const targetTilt = isStalk
      ? 0.36 * Math.sin(time * 0.8 + 0.7)
      : isChase
      ? 0.38 * Math.sin(time * 5.2)
      : 0.14 * Math.sin(time * 0.9);
    const targetYaw =
      state === 'investigate' || state === 'search_wardrobe'
        ? Math.sin(time * 1.9) * 0.46
        : 0;
    head.rotation.z = THREE.MathUtils.lerp(
      head.rotation.z,
      Math.max(-0.44, Math.min(0.44, targetTilt + twitchOffset * 0.65)),
      dt * 8
    );
    head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, targetYaw, dt * 5);
    head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, isChase ? -0.16 : 0.08, dt * 5);
    // Head lunges forward when hunting so the gaping mouth leads the chase
    head.position.z = THREE.MathUtils.lerp(head.position.z, isChase ? 0.068 + 0.012 : 0.068, dt * 5);

    // Organic horror mouth & tongue animation per AI state:
    //  - patrol: nearly closed with faint breathing slit (tongue fully tucked inside)
    //  - stalk / intro: slow eerie breathing gape (tongue shifts softly behind parted teeth)
    //  - investigate / search: tense whisper tremor
    //  - chase: wide snarling gape punctuated by sudden snapping bites (tongue retracts before each snap!)
    let jawTarget: number;
    let snarlTarget: number;
    let extTarget: number;
    let curlTarget = 0.28;
    let wagTarget = 0;
    let quiverAmt = 0;

    if (isChase) {
      // ~1.7s cycle: wide snarling shriek -> crisp sudden bite snap -> yank back open
      const cycle = (time * 0.58) % 1;
      const biting = cycle > 0.78 && cycle < 0.9;
      if (biting) {
        jawTarget = 0.14;
        snarlTarget = 0.9;
        extTarget = 0; // pull tongue safely inside before teeth close
      } else {
        jawTarget = 0.38 + Math.sin(time * 11) * 0.045 + Math.sin(time * 3.1) * 0.04;
        snarlTarget = 0.68;
        // Protrude ominously over lower lip during the middle of the open shriek
        const showWindow = smoothstep(0.08, 0.24, cycle) * (1 - smoothstep(0.58, 0.74, cycle));
        extTarget = 0.18 + 0.42 * showWindow;
        curlTarget = 0.48 + Math.sin(time * 5.2) * 0.18;
        wagTarget = Math.sin(time * 4.4) * 0.48 * showWindow;
        quiverAmt = 0.0012 * Math.sin(time * 32);
      }
    } else if (isStalk) {
      jawTarget = 0.11 + Math.sin(time * 0.85) * 0.045;
      snarlTarget = 0.14 + Math.max(0, Math.sin(time * 0.85)) * 0.1;
      extTarget = 0; // stays eerily hidden behind parted teeth
    } else if (state === 'investigate') {
      jawTarget = 0.09 + Math.sin(time * 3.8) * 0.025;
      snarlTarget = 0.08;
      extTarget = 0;
    } else {
      jawTarget = 0.03 + Math.sin(time * 1.5) * 0.01;
      snarlTarget = 0;
      extTarget = 0;
    }

    const jawRate = jawTarget < jawOpen && isChase ? 18 : 10;
    jawOpen = THREE.MathUtils.lerp(jawOpen, jawTarget, Math.min(1, dt * jawRate));
    snarlAmt = THREE.MathUtils.lerp(snarlAmt, snarlTarget, Math.min(1, dt * 8));
    // Retract quickly when closing, extend smoothly when opening
    const extRate = extTarget < tongueExt ? 20 : 6.5;
    tongueExt = THREE.MathUtils.lerp(tongueExt, extTarget, Math.min(1, dt * extRate));
    tongueCurl = THREE.MathUtils.lerp(tongueCurl, curlTarget, Math.min(1, dt * 8));
    tongueWag = THREE.MathUtils.lerp(tongueWag, wagTarget, Math.min(1, dt * 8));

    applyMouthPose(jawOpen, snarlAmt, tongueExt, tongueCurl, tongueWag, quiverAmt);
    cavityMat.color.setHex(isChase ? 0x2c0508 : 0x160408);

    const leftX = isChase ? -1.25 + Math.sin(time * 8) * 0.14 : -0.14 + Math.sin(time * 1.6) * 0.05;
    const rightX =
      bellShake > 0.05
        ? -0.82
        : isChase
        ? -1.18 + Math.cos(time * 8) * 0.14
        : -0.22 + Math.cos(time * 1.6) * 0.05;
    left.arm.rotation.x = THREE.MathUtils.lerp(left.arm.rotation.x, leftX, dt * 6);
    left.arm.rotation.z = isChase ? -0.28 : -0.12;
    left.elbow.rotation.x = THREE.MathUtils.lerp(left.elbow.rotation.x, isChase ? -0.35 : -0.26, dt * 6);
    left.elbow.rotation.z = 0;

    right.arm.rotation.x = THREE.MathUtils.lerp(right.arm.rotation.x, rightX, dt * 8);
    right.arm.rotation.z = bellShake > 0.05 ? 0.22 : isChase ? 0.28 : 0.12;
    right.elbow.rotation.x = THREE.MathUtils.lerp(
      right.elbow.rotation.x,
      bellShake > 0.05 ? -0.78 : isChase ? -0.38 : -0.34,
      dt * 8
    );
    right.elbow.rotation.z = 0;

    if (bellShake > 0.02) {
      bellPivot.rotation.z = Math.sin(time * 38) * 0.65 * bellShake;
    } else {
      bellPivot.rotation.z = Math.sin(time * 2.4) * 0.07;
    }

    // Strict monotonic positive X rotation drifts rear layers BACKWARD (-Z) so zero layer ever crosses!
    // backHair (inner) < cape (middle) < mantle (outer)
    const speedBillow = Math.min(0.24, speed * 0.065);
    const waveBase = Math.sin(time * (isChase ? 5.2 : 1.9));
    backHairPivot.rotation.x = 0.02 + speedBillow * 0.5 + waveBase * 0.015;
    backHairPivot.rotation.z = Math.sin(time * 1.4) * 0.02;

    veil.rotation.x = 0.06 + speedBillow + waveBase * 0.025;
    veil.rotation.z = Math.sin(time * 1.4 + 0.4) * 0.025;

    mantle.rotation.x = 0.11 + speedBillow * 1.15 + Math.cos(time * 2.1) * 0.03;
    mantle.rotation.z = Math.sin(time * 1.4 + 0.8) * 0.03;

    // Keep side curtains locked cleanly to head with zero rotation drift
    hairMesh.rotation.set(0, 0, 0);

    mist.material.opacity = (isChase ? 0.34 : 0.18) + Math.sin(time * 2.4) * 0.03;
    const ms = 1.65 + Math.sin(time * 1.8) * 0.1;
    mist.scale.set(ms, ms * 0.36, 1);

    underGlowMat.opacity = (isChase ? 0.36 : 0.08) + Math.sin(time * 3.2) * 0.03;
    underGlowMat.color.setHex(isChase ? 0xff2614 : 0x6a1a14);
    underGlow.scale.set(isChase ? 1.55 : 1.15, isChase ? 2.1 : 1.5, 1);

    // Dead pale eyes turn blood-red when hunting; aura shifts to violent crimson
    eyeMat.color.setHex(isChase ? 0xff4a38 : isStalk ? 0xe3cbc0 : 0xc9c3b4);
    auraLight.color.setHex(isChase ? 0xff4a3a : isStalk ? 0xc8a4a0 : 0x9fc0dc);
    auraLight.intensity = isChase ? 3.0 + Math.sin(time * 10) * 0.9 : isStalk ? 1.5 : 1.15;

    // Unsettling subtle breathing / shoulder heave
    shoulders.position.y = 1.5 + Math.sin(time * (isChase ? 6.0 : 1.8)) * (isChase ? 0.012 : 0.006);
  };

  return {
    root,
    body,
    head,
    jaw,
    mouthVoid,
    leftArm: left.arm,
    rightArm: right.arm,
    bellPivot,
    veil,
    hairStrands,
    auraLight,
    eyeMat,
    setVisible: (v: boolean) => {
      root.visible = v;
    },
    setOpacity,
    setGaze: (target: THREE.Vector3) => {
      gazeTarget.copy(target);
    },
    update,
  };
}
