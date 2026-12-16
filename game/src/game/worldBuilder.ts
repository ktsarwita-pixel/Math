import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CEILING_HEIGHT,
  CLOCK_POS,
  FRONT_DOOR_POS,
  GRAMOPHONE_POS,
  RELICS,
  WALL_SPECS,
  WARDROBES,
  WELL_POS,
} from './mapData';
import type { TexturePack } from './textures';
import type { ObjectiveStage, RelicId } from './types';

export interface FlickerLight {
  light: THREE.PointLight;
  base: number;
  phase: number;
  speed: number;
  amount: number;
  x: number;
  z: number;
}

export interface WorldHandles {
  group: THREE.Group;
  hemiLight: THREE.HemisphereLight;
  moonLight: THREE.DirectionalLight;
  wellLight: THREE.PointLight;
  relicMeshes: Map<RelicId, THREE.Group>;
  setRelicCollected: (id: RelicId, collected: boolean) => void;
  setStageVisuals: (stage: ObjectiveStage, collectedCount: number) => void;
  setPortraitsCursed: (cursed: boolean) => void;
  update: (
    dt: number,
    time: number,
    amenaX: number,
    amenaZ: number,
    lightning: number,
    gramoPlaying: boolean,
    stage: ObjectiveStage,
    flickerBurst: number,
    skipRain?: boolean
  ) => void;
  reset: () => void;
}

export function buildWorld(
  scene: THREE.Scene,
  tex: TexturePack,
  isMobile: boolean
): WorldHandles {
  const group = new THREE.Group();
  scene.add(group);

  const flickerLights: FlickerLight[] = [];
  const swingingLamps: { pivot: THREE.Group; phase: number }[] = [];
  const candleFlames: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  const portraitMeshes: { mesh: THREE.Mesh; frame: THREE.Group; baseRotZ: number }[] = [];
  const mistSprites: { sprite: THREE.Sprite; baseX: number; baseZ: number; phase: number }[] = [];
  const relicMeshes = new Map<RelicId, THREE.Group>();
  const relicHalos = new Map<RelicId, THREE.Sprite>();
  const doorLocks: THREE.Mesh[] = [];
  const doorChains = new THREE.Group();
  let doorEscapeGlow: THREE.Sprite;
  let wellWaterMat: THREE.MeshBasicMaterial;
  let wellGlow: THREE.Sprite;
  let wellSealRing: THREE.Mesh;
  let rockingChair: THREE.Group;
  let clockPendulum: THREE.Group;
  let gramoDisc: THREE.Mesh;
  let potRack: THREE.Group;
  let mosquitoCurtain: THREE.Group;

  // Shared materials (Lambert on mobile cuts PBR shader cost dramatically!)
  const woodMat: THREE.Material = isMobile
    ? new THREE.MeshLambertMaterial({ map: tex.woodDark })
    : new THREE.MeshStandardMaterial({
        map: tex.woodDark,
        bumpMap: tex.woodBump,
        bumpScale: 0.015,
        roughness: 0.72,
        metalness: 0.05,
      });

  const trimMat: THREE.Material = isMobile
    ? new THREE.MeshLambertMaterial({ color: 0x2a1b11 })
    : new THREE.MeshStandardMaterial({
        color: 0x2a1b11,
        roughness: 0.78,
        metalness: 0.05,
      });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89e48,
    roughness: 0.3,
    metalness: 0.86,
  });

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x25282c,
    roughness: 0.55,
    metalness: 0.78,
  });

  const clothWhiteMat: THREE.Material = isMobile
    ? new THREE.MeshLambertMaterial({ color: 0xb9b09e })
    : new THREE.MeshStandardMaterial({
        color: 0xb9b09e,
        roughness: 0.92,
      });

  const maroonMat: THREE.Material = isMobile
    ? new THREE.MeshLambertMaterial({ color: 0x4c1d1a })
    : new THREE.MeshStandardMaterial({
        color: 0x4c1d1a,
        roughness: 0.88,
      });

  const addGlow = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale: number,
    color: number,
    opacity = 0.65
  ): THREE.Sprite => {
    const mat = new THREE.SpriteMaterial({
      map: tex.glowSprite,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    parent.add(sp);
    return sp;
  };

  const addCandle = (x: number, y: number, z: number, h = 0.16, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const wax = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, h, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.75 })
    );
    wax.position.y = h / 2;
    g.add(wax);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.015 * scale, 0.048 * scale, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27a })
    );
    flame.position.y = h + 0.025 * scale;
    g.add(flame);
    candleFlames.push({ mesh: flame, baseY: flame.position.y, phase: Math.random() * 10 });
    addGlow(g, 0, h + 0.03, 0, 0.42 * scale, 0xff9e3d, 0.62);
    group.add(g);
  };

  const addKeroseneLamp = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.09, 12), brassMat);
    base.position.y = 0.045;
    g.add(base);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.052, 0.18, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffb964,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    glass.position.y = 0.18;
    g.add(glass);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.02, 0.06, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe09a })
    );
    flame.position.y = 0.14;
    g.add(flame);
    candleFlames.push({ mesh: flame, baseY: 0.14, phase: Math.random() * 10 });
    addGlow(g, 0, 0.16, 0, 0.78, 0xff9b3b, 0.68);
    group.add(g);
  };

  const addHangingLamp = (x: number, z: number, color = 0xffa448) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, CEILING_HEIGHT, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.72, 6), ironMat);
    cord.position.y = -0.36;
    pivot.add(cord);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.16, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x2a332b,
        roughness: 0.45,
        metalness: 0.5,
        side: THREE.DoubleSide,
      })
    );
    shade.position.y = -0.74;
    pivot.add(shade);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe4ad })
    );
    bulb.position.y = -0.79;
    pivot.add(bulb);
    addGlow(pivot, 0, -0.82, 0, 1.35, color, 0.55);
    group.add(pivot);
    swingingLamps.push({ pivot, phase: Math.random() * Math.PI * 2 });
  };

  // ==================== 1. LIGHTING ====================
  const hemiLight = new THREE.HemisphereLight(0x4b6c8c, 0x241b14, 0.72);
  group.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0x95bee8, 0.95);
  moonLight.position.set(-10, 18, -22);
  group.add(moonLight);

  const addRoomLight = (
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    amount = 0.12,
    speed = 3.2
  ): THREE.PointLight => {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    group.add(light);
    flickerLights.push({
      light,
      base: intensity,
      phase: Math.random() * 10,
      speed,
      amount,
      x,
      z,
    });
    return light;
  };

  // Room & multi-hallway lights (5 balanced lights on mobile for smooth FPS across 42×42m mansion!)
  let wellLight: THREE.PointLight;
  if (isMobile) {
    addRoomLight(0, 3.1, 0.0, 0xffa44e, 6.4, 26.0, 0.1, 2.8); // Grand Hall & Cross Halls
    addRoomLight(-14.5, 2.85, -1.5, 0xe8a862, 4.6, 19.0, 0.14, 3.5); // West Gallery & West Wing
    addRoomLight(14.5, 2.85, -1.5, 0xe2bc78, 4.6, 19.0, 0.14, 3.9); // East Gallery & East Wing
    addRoomLight(21.0, 2.85, 0.0, 0xe2bc78, 4.4, 18.0, 0.14, 3.8); // East Annex wing
    wellLight = addRoomLight(WELL_POS.x, 2.8, WELL_POS.z, 0x7ab4e0, 7.2, 24.0, 0.12, 2.4); // Wide courtyard
  } else {
    addRoomLight(0, 3.1, 7.2, 0xffa652, 4.8, 16.0, 0.1, 2.8); // Grand Hall south
    addRoomLight(0, 3.1, -4.6, 0xff9a44, 4.4, 16.5, 0.18, 4.1); // Grand Hall north
    addRoomLight(-10.0, 2.7, 7.4, 0xffa450, 5.0, 15.5, 0.12, 2.6); // SW Parlor
    addRoomLight(-9.4, 2.4, -7.2, 0xf29c52, 4.4, 15.0, 0.2, 5.2); // NW Mother's Room
    addRoomLight(10.0, 2.8, 7.4, 0xd8c682, 4.5, 15.5, 0.16, 3.7); // SE Kitchen
    addRoomLight(6.5, 2.5, -7.2, 0xff7b42, 4.8, 15.0, 0.22, 4.8); // NE Cult Study
    addRoomLight(-16.4, 2.85, 0.0, 0xffaa58, 4.2, 16.0, 0.14, 3.2); // West Gallery
    addRoomLight(16.4, 2.85, 0.0, 0xe8b86a, 4.2, 16.0, 0.14, 3.4); // East Gallery
    addRoomLight(21.0, 2.8, 7.4, 0xe0b06a, 4.4, 15.5, 0.14, 3.4); // East Annex chamber
    addRoomLight(21.0, 2.6, -7.0, 0xe8b86a, 4.4, 15.0, 0.16, 3.6); // East Annex store
    addRoomLight(0, 2.95, -12.4, 0x8bb6df, 3.8, 18.0, 0.1, 2.5); // North Cloister
    wellLight = addRoomLight(WELL_POS.x, 2.8, WELL_POS.z, 0x7ab4e0, 6.4, 20.0, 0.12, 2.4);
    addRoomLight(-10.5, 3.0, -20.8, 0x7aa8d8, 4.4, 14.5, 0.08, 1.8); // Amena's grave
  }

  // ==================== 2. FLOORS, CEILING & EXTERIOR GROUND ====================
  const addFloor = (
    x1: number,
    x2: number,
    z1: number,
    z2: number,
    map: THREE.CanvasTexture,
    tileSize: number,
    roughness: number,
    bump?: THREE.CanvasTexture
  ) => {
    const w = x2 - x1;
    const d = z2 - z1;
    const t = tex.cloneRepeat(map, w / tileSize, d / tileSize);
    const b = bump ? tex.cloneRepeat(bump, w / tileSize, d / tileSize) : null;
    const floorMat: THREE.Material = isMobile
      ? new THREE.MeshLambertMaterial({ map: t })
      : new THREE.MeshStandardMaterial({
          map: t,
          bumpMap: b,
          bumpScale: 0.015,
          roughness,
          metalness: 0.06,
        });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    group.add(mesh);
  };

  // Grand Hallway & North Cloister: vintage Dutch-Indies tegel checkerboard
  addFloor(-3.0, 3.0, -10.8, 14.0, tex.tegelFloor, 2.3, 0.52, tex.tegelBump);
  addFloor(-18.0, 24.0, -14.0, -10.8, tex.tegelFloor, 2.3, 0.54, tex.tegelBump);
  // West & East Cross Halls: warm checkered tegel corridors
  addFloor(-14.8, -3.0, -1.8, 1.8, tex.tegelFloor, 2.2, 0.54, tex.tegelBump);
  addFloor(3.0, 14.8, -1.8, 1.8, tex.tegelFloor, 2.2, 0.54, tex.tegelBump);
  // East Annex connecting hall
  addFloor(18.0, 24.0, -1.8, 1.8, tex.tegelFloor, 2.2, 0.54, tex.tegelBump);
  // West & East Flanking Galleries: long dark teak corridors
  addFloor(-18.0, -14.8, -10.8, 14.0, tex.woodFloor, 2.8, 0.64, tex.woodBump);
  addFloor(14.8, 18.0, -10.8, 14.0, tex.woodFloor, 2.8, 0.64, tex.woodBump);
  // East Annex wing
  addFloor(18.0, 24.0, 1.8, 14.0, tex.woodFloor, 2.8, 0.64, tex.woodBump);
  addFloor(18.0, 24.0, -10.8, -1.8, tex.woodFloor, 3.0, 0.68, tex.woodBump);
  // Wing rooms
  addFloor(-14.8, -3.0, 1.8, 14.0, tex.tegelFloor, 2.5, 0.58, tex.tegelBump); // Parlor
  addFloor(-14.8, -3.0, -10.8, -1.8, tex.woodFloor, 3.0, 0.68, tex.woodBump); // Mother's Room
  addFloor(3.0, 14.8, -10.8, -1.8, tex.woodFloor, 3.0, 0.68, tex.woodBump); // Cult Study
  addFloor(3.0, 14.8, 1.8, 14.0, tex.kitchenTile, 2.2, 0.56); // Old Kitchen
  // Wide Rainy Courtyard: wet mossy flagstones
  addFloor(-18.2, 24.2, -28.2, -14.0, tex.courtyardGround, 4.4, 0.36);

  // Exterior surrounding dark plantation ground
  const extGround = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    isMobile
      ? new THREE.MeshLambertMaterial({ color: 0x101511 })
      : new THREE.MeshStandardMaterial({ color: 0x101511, roughness: 0.9 })
  );
  extGround.rotation.x = -Math.PI / 2;
  extGround.position.set(0, -0.04, -6);
  group.add(extGround);

  // Interior ceiling + dark colonial teak beams across full 42×28m roof
  const ceilTex = tex.cloneRepeat(tex.ceiling, 10.5, 7);
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(42.2, 28.2),
    isMobile
      ? new THREE.MeshLambertMaterial({ map: ceilTex })
      : new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(3.0, CEILING_HEIGHT, 0);
  group.add(ceiling);

  for (const bz of [-10.8, -6.3, -1.8, 1.8, 7.6, 11.2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(42, 0.24, 0.26), trimMat);
    beam.position.set(3.0, CEILING_HEIGHT - 0.12, bz);
    group.add(beam);
  }

  // ==================== 3. WALLS, DOORWAYS & WINDOWS ====================
  const windowGlassMat = new THREE.MeshBasicMaterial({
    map: tex.windowGlass,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Cache wall materials by rounded UV repeat so static mesh merging batches walls across rooms!
  const wallMatCache = new Map<string, THREE.Material>();
  const getWallMat = (kind: 'full' | 'upper' | 'courtyard', rx: number, ry: number): THREE.Material => {
    const qx = Math.max(0.5, Math.round(rx * 2) / 2);
    const qy = Math.max(0.5, Math.round(ry * 2) / 2);
    const key = `${kind}|${qx}|${qy}`;
    const hit = wallMatCache.get(key);
    if (hit) return hit;
    let mat: THREE.Material;
    if (kind === 'courtyard') {
      const m = tex.cloneRepeat(tex.mossyBrick, qx, qy);
      mat = isMobile
        ? new THREE.MeshLambertMaterial({ map: m })
        : new THREE.MeshStandardMaterial({
            map: m,
            bumpMap: tex.cloneRepeat(tex.mossyBrickBump, qx, qy),
            bumpScale: 0.03,
            roughness: 0.86,
          });
    } else if (kind === 'full') {
      const m = tex.cloneRepeat(tex.wallFull, qx, 1);
      mat = isMobile
        ? new THREE.MeshLambertMaterial({ map: m })
        : new THREE.MeshStandardMaterial({
            map: m,
            bumpMap: tex.wallBump,
            bumpScale: 0.014,
            roughness: 0.84,
          });
    } else {
      const m = tex.cloneRepeat(tex.wallUpper, qx, qy);
      mat = isMobile
        ? new THREE.MeshLambertMaterial({ map: m })
        : new THREE.MeshStandardMaterial({ map: m, roughness: 0.85 });
    }
    wallMatCache.set(key, mat);
    return mat;
  };

  const makeWallBox = (
    axis: 'x' | 'z',
    fixed: number,
    a: number,
    b: number,
    y0: number,
    y1: number,
    thickness: number,
    kind: 'full' | 'upper' | 'lower' | 'courtyard'
  ) => {
    const len = b - a;
    const h = y1 - y0;
    if (len < 0.02 || h < 0.02) return;
    const mat =
      kind === 'lower'
        ? woodMat
        : kind === 'courtyard'
        ? getWallMat('courtyard', len / 2.4, h / 1.8)
        : kind === 'full'
        ? getWallMat('full', len / 3.2, 1)
        : getWallMat('upper', len / 3.2, h / 2.4);
    const geo =
      axis === 'x'
        ? new THREE.BoxGeometry(len, h, thickness)
        : new THREE.BoxGeometry(thickness, h, len);
    const mesh = new THREE.Mesh(geo, mat);
    const mid = (a + b) / 2;
    mesh.position.set(axis === 'x' ? mid : fixed, (y0 + y1) / 2, axis === 'x' ? fixed : mid);
    group.add(mesh);
  };

  const ventBackingMat = new THREE.MeshBasicMaterial({ color: 0x0b0806 });
  const doorLeafMat = new THREE.MeshStandardMaterial({
    map: tex.frontDoor,
    color: 0x82654c,
    roughness: 0.72,
  });
  const curtMat = isMobile
    ? new THREE.MeshLambertMaterial({ color: 0x3b352c, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.95, side: THREE.DoubleSide });

  const addFrame = (
    axis: 'x' | 'z',
    fixed: number,
    start: number,
    end: number,
    sill: number,
    top: number,
    thickness: number,
    kind: 'door' | 'window' | 'frontdoor'
  ) => {
    const isWindow = kind === 'window';
    const len = end - start;
    const h = top - sill;
    const mid = (start + end) / 2;
    const fg = new THREE.Group();
    fg.position.set(axis === 'x' ? mid : fixed, 0, axis === 'x' ? fixed : mid);
    if (axis === 'z') fg.rotation.y = Math.PI / 2;

    const d = thickness + 0.1;
    // Flush full-depth colonial jambs + proud outer architrave molding (zero gap or z-fighting!)
    const jambGeo = new THREE.BoxGeometry(0.12, h, d);
    const jl = new THREE.Mesh(jambGeo, trimMat);
    jl.position.set(-len / 2 + 0.06, sill + h / 2, 0);
    const jr = new THREE.Mesh(jambGeo, trimMat);
    jr.position.set(len / 2 - 0.06, sill + h / 2, 0);

    // Outer casing strips protruding cleanly past wall plaster on both faces
    const casingGeo = new THREE.BoxGeometry(0.08, h + 0.14, thickness + 0.14);
    const cl = new THREE.Mesh(casingGeo, trimMat);
    cl.position.set(-len / 2 - 0.02, sill + h / 2 + 0.03, 0);
    const cr = new THREE.Mesh(casingGeo, trimMat);
    cr.position.set(len / 2 + 0.02, sill + h / 2 + 0.03, 0);

    // Header lintel seated accurately ON top edge of opening (bottom edge at y = top)
    const header = new THREE.Mesh(new THREE.BoxGeometry(len + 0.24, 0.14, thickness + 0.15), trimMat);
    header.position.set(0, top + 0.06, 0);
    fg.add(jl, jr, cl, cr, header);

    if (isWindow) {
      const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(len + 0.24, 0.1, thickness + 0.16), trimMat);
      sillMesh.position.set(0, sill, 0);
      fg.add(sillMesh);
      // Rain-streaked glass pane
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.16, h - 0.08), windowGlassMat);
      glass.position.set(0, sill + h / 2, 0);
      fg.add(glass);
      // Colonial wooden mullions
      for (const frac of [-0.17, 0.17]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.07), trimMat);
        bar.position.set(len * frac, sill + h / 2, 0);
        fg.add(bar);
      }
      const hbar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.055, 0.07), trimMat);
      hbar.position.set(0, sill + h * 0.52, 0);
      fg.add(hbar);
      // Interior drape curtains placed on the room side
      for (const s of [-1, 1]) {
        const curt = new THREE.Mesh(new THREE.PlaneGeometry(0.3, h + 0.36), curtMat);
        curt.position.set(s * (len / 2 - 0.1), sill + h / 2 - 0.06, fixed > 0 ? -0.22 : 0.22);
        fg.add(curt);
      }
    } else {
      // Crisp floor threshold plank (eliminates floating wall seam at bottom!)
      const thresh = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.028, thickness + 0.12), trimMat);
      thresh.position.set(0, 0.014, 0);
      fg.add(thresh);

      // Proud louvered Indonesian colonial transom vent (ventilasi) sitting OUTSIDE upper wall plaster
      const ventW = Math.max(0.8, len - 0.18);
      const ventY = top + 0.34;
      const ventBack = new THREE.Mesh(new THREE.BoxGeometry(ventW, 0.32, thickness + 0.05), ventBackingMat);
      ventBack.position.set(0, ventY, 0);
      const ventFrameTop = new THREE.Mesh(new THREE.BoxGeometry(ventW + 0.1, 0.055, thickness + 0.1), trimMat);
      ventFrameTop.position.set(0, ventY + 0.17, 0);
      const ventFrameBot = new THREE.Mesh(new THREE.BoxGeometry(ventW + 0.1, 0.055, thickness + 0.1), trimMat);
      ventFrameBot.position.set(0, ventY - 0.17, 0);
      fg.add(ventBack, ventFrameTop, ventFrameBot);
      for (let slat = -1; slat <= 1; slat++) {
        const sMesh = new THREE.Mesh(new THREE.BoxGeometry(ventW - 0.06, 0.032, thickness + 0.09), trimMat);
        sMesh.position.set(0, ventY + slat * 0.085, 0);
        fg.add(sMesh);
      }

      // Half-open dark-teak colonial door leaves on regular interior doorways (swung flat out of walk lane!)
      if (kind === 'door' && len <= 2.9) {
        const leafW = Math.min(1.08, (len - 0.28) * 0.48);
        const leafH = h - 0.05;
        const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.06);
        leafGeo.translate(leafW * 0.5, 0, 0);
        const leftLeaf = new THREE.Mesh(leafGeo, doorLeafMat);
        leftLeaf.position.set(-len / 2 + 0.11, sill + leafH * 0.5 + 0.02, 0.05);
        leftLeaf.rotation.y = Math.PI * 0.52; // tucked nearly flat into side wall — doorway stays wide clear!
        const rightLeafGeo = new THREE.BoxGeometry(leafW, leafH, 0.06);
        rightLeafGeo.translate(-leafW * 0.5, 0, 0);
        const rightLeaf = new THREE.Mesh(rightLeafGeo, doorLeafMat);
        rightLeaf.position.set(len / 2 - 0.11, sill + leafH * 0.5 + 0.02, 0.05);
        rightLeaf.rotation.y = -Math.PI * 0.52;
        fg.add(leftLeaf, rightLeaf);
      }
    }
    group.add(fg);
  };

  for (const w of WALL_SPECS) {
    const sorted = [...w.openings].sort((a, b) => a.start - b.start);
    let cursor = w.from;
    const baseKind = w.material === 'courtyard' ? 'courtyard' : 'full';
    for (const op of sorted) {
      makeWallBox(w.axis, w.fixed, cursor, op.start, 0, w.height, w.thickness, baseKind);
      if (op.sill > 0) {
        makeWallBox(w.axis, w.fixed, op.start, op.end, 0, op.sill, w.thickness, 'lower');
      }
      if (op.top < w.height) {
        makeWallBox(w.axis, w.fixed, op.start, op.end, op.top, w.height, w.thickness, 'upper');
      }
      addFrame(w.axis, w.fixed, op.start, op.end, op.sill, op.top, w.thickness, op.kind);
      cursor = op.end;
    }
    makeWallBox(w.axis, w.fixed, cursor, w.to, 0, w.height, w.thickness, baseKind);

    // Wrought-iron spikes atop courtyard brick walls
    if (w.material === 'courtyard') {
      const len = w.to - w.from;
      const cap = new THREE.Mesh(
        w.axis === 'x'
          ? new THREE.BoxGeometry(len + 0.2, 0.12, w.thickness + 0.1)
          : new THREE.BoxGeometry(w.thickness + 0.1, 0.12, len + 0.2),
        new THREE.MeshStandardMaterial({ color: 0x333730, roughness: 0.9 })
      );
      cap.position.set(
        w.axis === 'x' ? (w.from + w.to) / 2 : w.fixed,
        w.height + 0.06,
        w.axis === 'x' ? w.fixed : (w.from + w.to) / 2
      );
      group.add(cap);
    }
  }

  // Grand Hall arch pilasters repeating down the central corridor
  for (const az of [10.0, 4.2, -3.2, -9.8]) {
    for (const sx of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.26, CEILING_HEIGHT, 0.36), trimMat);
      pil.position.set(sx * 2.78, CEILING_HEIGHT / 2, az);
      group.add(pil);
    }
    const drop = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.36, 0.34), trimMat);
    drop.position.set(0, CEILING_HEIGHT - 0.22, az);
    group.add(drop);
  }

  // Pilaster arches framing the West & East Cross Halls and North Cloister intersections
  for (const ax of [-12.0, -6.0, 6.0, 12.0]) {
    const drop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 3.55), trimMat);
    drop.position.set(ax, CEILING_HEIGHT - 0.2, 0);
    group.add(drop);
  }
  for (const ax of [-14.8, -3.0, 3.0, 14.8]) {
    const drop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 3.15), trimMat);
    drop.position.set(ax, CEILING_HEIGHT - 0.21, -12.4);
    group.add(drop);
  }

  // ==================== 4. CHAINED FRONT DOOR (ESCAPE) ====================
  {
    const dg = new THREE.Group();
    dg.position.set(FRONT_DOOR_POS.x, 0, FRONT_DOOR_POS.z);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(2.86, 2.98, 0.14),
      new THREE.MeshStandardMaterial({ map: tex.frontDoor, roughness: 0.65 })
    );
    panel.position.y = 1.49;
    dg.add(panel);

    // Heavy crossed iron chains & 4 glowing ritual padlocks
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.07, 0.06), ironMat);
    bar1.position.set(0, 1.5, -0.1);
    bar1.rotation.z = 0.24;
    const bar2 = bar1.clone();
    bar2.rotation.z = -0.24;
    doorChains.add(bar1, bar2);

    for (let i = 0; i < 4; i++) {
      const lock = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.15, 0.06),
        new THREE.MeshStandardMaterial({
          color: 0xc2933e,
          emissive: 0xaa2618,
          emissiveIntensity: 0.9,
          metalness: 0.7,
          roughness: 0.35,
        })
      );
      lock.position.set((i - 1.5) * 0.4, 1.5, -0.14);
      doorChains.add(lock);
      doorLocks.push(lock);
    }
    dg.add(doorChains);

    doorEscapeGlow = addGlow(dg, 0, 1.5, -0.28, 3.4, 0xffd27d, 0);
    group.add(dg);
  }

  // ==================== 5. HAUNTED PORTRAITS HELPER ====================
  const addPortrait = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    map: THREE.CanvasTexture,
    corruptible = false
  ) => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x4b351e, roughness: 0.55, metalness: 0.3 })
    );
    fg.add(frame);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map, roughness: 0.65 })
    );
    art.position.z = 0.036;
    fg.add(art);
    group.add(fg);
    if (corruptible) {
      portraitMeshes.push({ mesh: art, frame: fg, baseRotZ: 0 });
    }
  };

  // ==================== 6. MULTI-HALLWAY LAMPS, RUNNERS & PROPS ====================
  // Grand Hall lamps
  addHangingLamp(0, 9.8);
  addHangingLamp(0, 2.4);
  addHangingLamp(0, -5.0);
  addHangingLamp(0, -12.4);
  // Cross Hallway lamps
  addHangingLamp(-8.9, 0, 0xffaa56);
  addHangingLamp(8.9, 0, 0xffaa56);
  // West & East Flanking Gallery lamps
  addHangingLamp(-16.4, -5.0, 0xe8b468);
  addHangingLamp(-16.4, 5.2, 0xe8b468);
  addHangingLamp(16.4, -5.0, 0xe8b468);
  addHangingLamp(16.4, 5.2, 0xe8b468);
  // North Cloister lamps
  addHangingLamp(-8.9, -12.4, 0x9ec4ea);
  addHangingLamp(8.9, -12.4, 0x9ec4ea);

  const runnerMat = new THREE.MeshStandardMaterial({ map: tex.batikRug, roughness: 0.92 });
  // Grand Hall runner
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 23.0), runnerMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.015, 0.0);
  group.add(runner);
  // Cross Hall runners
  for (const cx of [-8.9, 8.9]) {
    const cr = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 1.5), runnerMat);
    cr.rotation.x = -Math.PI / 2;
    cr.position.set(cx, 0.015, 0);
    group.add(cr);
  }
  // West & East Gallery runners
  for (const gx of [-16.4, 16.4]) {
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 21.0), runnerMat);
    gr.rotation.x = -Math.PI / 2;
    gr.position.set(gx, 0.015, 0.8);
    group.add(gr);
  }
  // East Annex hallway runner — stops behind the door threshold planks (they
  // span z 1.6…2.0 and −2.0…−1.6), so the carpet edge never lies coplanar with
  // the threshold it crosses.
  const annexRunner = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.9), runnerMat);
  annexRunner.rotation.x = -Math.PI / 2;
  annexRunner.position.set(21.0, 0.015, 0);
  group.add(annexRunner);
  // East Annex runners — same inset from the north/south thresholds
  const annexNRunner = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 11.8), runnerMat);
  annexNRunner.rotation.x = -Math.PI / 2;
  annexNRunner.position.set(21.0, 0.015, 8.0);
  group.add(annexNRunner);
  const annexSRunner = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 8.4), runnerMat);
  annexSRunner.rotation.x = -Math.PI / 2;
  annexSRunner.position.set(21.0, 0.015, -6.3);
  group.add(annexSRunner);
  // North Cloister runner
  const clr = new THREE.Mesh(new THREE.PlaneGeometry(31.0, 1.4), runnerMat);
  clr.rotation.x = -Math.PI / 2;
  clr.position.set(0, 0.015, -12.4);
  group.add(clr);

  // Gallery wall portraits & eerie flickering hallway candles
  addPortrait(-14.62, 2.2, 3.6, Math.PI / 2, 0.85, 1.12, tex.portraitNormal, true);
  addPortrait(-14.62, 2.2, -3.5, Math.PI / 2, 0.78, 0.62, tex.cultPhoto, false);
  addPortrait(14.62, 2.2, 3.6, -Math.PI / 2, 0.85, 1.12, tex.portraitNormal, true);
  addPortrait(14.62, 2.2, -3.5, -Math.PI / 2, 0.78, 0.62, tex.cultPhoto, false);
  addCandle(-17.4, 0, -11.4, 0.22, 1.1);
  addCandle(17.4, 0, -11.4, 0.22, 1.1);
  addCandle(-17.4, 0, 12.8, 0.2, 1.0);
  addCandle(17.4, 0, 12.8, 0.2, 1.0);

  // East Annex — portraits & candle sconces
  addPortrait(18.18, 2.2, 10.6, Math.PI / 2, 0.72, 0.95, tex.portraitNormal, true);
  addPortrait(18.18, 2.2, -9.2, Math.PI / 2, 0.68, 0.8, tex.cultPhoto, false);
  addCandle(19.2, 0, 11.6, 0.18, 1);
  addCandle(19.2, 0, -9.6, 0.18, 1);
  addCandle(23.0, 0, 5.4, 0.16, 1);

  // West console table + kerosene lamp + Amena portrait
  const addTable = (x: number, z: number, w: number, d: number, h: number) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0, z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), woodMat);
    top.position.y = h - 0.035;
    tg.add(top);
    const legGeo = new THREE.BoxGeometry(0.07, h - 0.06, 0.07);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(sx * (w / 2 - 0.08), (h - 0.06) / 2, sz * (d / 2 - 0.08));
        tg.add(leg);
      }
    }
    group.add(tg);
    return tg;
  };

  // East Annex — north chamber furniture
  addTable(21.6, 9.4, 1.6, 0.8, 0.75);
  {
    const chair = new THREE.Group();
    // Tucked under the table's near edge (table ends at z = 9.8).
    chair.position.set(22.9, 0, 10.25);
    const legGeo = new THREE.BoxGeometry(0.06, 0.4, 0.06);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(sx * 0.18, 0.2, sz * 0.18);
      chair.add(leg);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), woodMat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.12), woodMat);
    back.position.set(0, 0.72, -0.18);
    chair.add(seat, back);
    group.add(chair);
  }
  {
    // Full-length cheval mirror: the frame used to hang on nothing. Two
    // tapered side stiles now carry it from the floor, plus a stretcher.
    const cheval = new THREE.Group();
    cheval.position.set(19.2, 0, 10.4);
    cheval.rotation.y = Math.PI / 2;
    const stileGeo = new THREE.BoxGeometry(0.06, 1.1, 0.06);
    for (const sx of [-1, 1]) {
      const stile = new THREE.Mesh(stileGeo, woodMat);
      stile.position.set(sx * 0.25, 0.55, 0);
      cheval.add(stile);
    }
    const stretcher = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), woodMat);
    stretcher.position.set(0, 0.28, 0);
    cheval.add(stretcher);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.05), trimMat);
    frame.position.y = 0.55;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xbfd6ea, metalness: 0.5, roughness: 0.15, side: THREE.DoubleSide })
    );
    glass.position.set(0, 0.55, 0.03);
    cheval.add(frame, glass);
    group.add(cheval);
  }
  {
    const crib = new THREE.Group();
    crib.position.set(20.3, 0, 3.4);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 1.5), woodMat);
    base.position.y = 0.18;
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 1.5), woodMat);
      slat.position.set(-0.4 + i * 0.16, 0.62, 0);
      crib.add(slat);
    }
    crib.add(base);
    group.add(crib);
  }
  // East Annex — store room contents
  for (const [sx, sz] of [[19.2, -8.9], [22.9, -3.4]]) {
    const shelf = new THREE.Group();
    shelf.position.set(sx, 0, sz);
    for (let i = 0; i < 3; i++) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.0), woodMat);
      board.position.set(0, 0.35 + i * 0.34, 0);
      shelf.add(board);
    }
    for (const pz of [-0.95, 0.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.06), woodMat);
      post.position.set(0, 0.67, pz);
      shelf.add(post);
    }
    group.add(shelf);
  }
  {
    const crates = new THREE.Group();
    crates.position.set(19.4, 0, -5.2);
    const crateGeo = new THREE.BoxGeometry(0.55, 0.4, 0.45);
    const a = new THREE.Mesh(crateGeo, woodMat);
    a.position.set(-0.28, 0.2, 0);
    const b = new THREE.Mesh(crateGeo, woodMat);
    b.position.set(0.28, 0.2, 0);
    const c = new THREE.Mesh(crateGeo, woodMat);
    c.position.set(0, 0.62, 0);
    crates.add(a, b, c);
    group.add(crates);
  }
  {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.72, 12), woodMat);
    barrel.position.set(22.6, 0.36, -8.9);
    group.add(barrel);
  }
  addTable(-2.48, 3.6, 0.6, 1.9, 0.84);
  addKeroseneLamp(-2.46, 0.84, 4.0);
  addCandle(-2.44, 0.84, 3.0, 0.16);
  addPortrait(-2.82, 2.2, 3.6, Math.PI / 2, 0.96, 1.28, tex.portraitNormal, true);
  addPortrait(-2.82, 2.2, 11.2, Math.PI / 2, 0.8, 0.6, tex.cultPhoto, false);
  addPortrait(2.82, 2.2, 3.8, -Math.PI / 2, 0.9, 0.68, tex.cultPhoto, false);
  addPortrait(2.82, 2.2, -9.8, -Math.PI / 2, 0.86, 1.15, tex.portraitNormal, true);

  // Soft cool-blue stormy moonlight backlight in the grand north courtyard archway
  addGlow(group, 0, 1.75, -14.8, 6.4, 0x6ea2d4, 0.36);

  addTable(2.48, 3.8, 0.56, 0.96, 0.8);
  addCandle(2.48, 0.8, 3.8, 0.18);

  // Grandfather clock (ticking at 3:00 AM!)
  {
    const cg = new THREE.Group();
    cg.position.set(CLOCK_POS.x, 0, CLOCK_POS.z);
    cg.rotation.y = -Math.PI / 2;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.35, 0.48), woodMat);
    body.position.y = 1.175;
    cg.add(body);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.16, 0.54), trimMat);
    crown.position.y = 2.4;
    cg.add(crown);
    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.21, 18),
      new THREE.MeshStandardMaterial({
        map: tex.clockFace,
        emissive: 0x3a2c18,
        emissiveIntensity: 0.4,
      })
    );
    dial.position.set(0, 1.98, 0.25);
    cg.add(dial);
    const cavity = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 0.92),
      new THREE.MeshBasicMaterial({ color: 0x0a0705 })
    );
    cavity.position.set(0, 1.15, 0.245);
    cg.add(cavity);
    clockPendulum = new THREE.Group();
    clockPendulum.position.set(0, 1.56, 0.26);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.66, 0.01), brassMat);
    rod.position.y = -0.33;
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12), brassMat);
    bob.rotation.x = Math.PI / 2;
    bob.position.y = -0.66;
    clockPendulum.add(rod, bob);
    cg.add(clockPendulum);
    group.add(cg);
  }

  // ==================== 7. SW PARLOR (MUSIC ROOM) ====================
  addHangingLamp(-9.0, 7.6);
  {
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.0, 5.8),
      new THREE.MeshStandardMaterial({ map: tex.batikRug, roughness: 0.92 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-9.6, 0.015, 7.6);
    group.add(rug);

    // Vintage sofa
    const sofa = new THREE.Group();
    sofa.position.set(-13.6, 0, 10.6);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.44, 2.35), maroonMat);
    seat.position.y = 0.24;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 2.35), maroonMat);
    back.position.set(-0.36, 0.7, 0);
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.18), woodMat);
    arm1.position.set(0, 0.52, 1.1);
    const arm2 = arm1.clone();
    arm2.position.z = -1.1;
    sofa.add(seat, back, arm1, arm2);
    group.add(sofa);

    // Coffee table + kerosene lamp
    addTable(-12.2, 10.6, 0.84, 1.35, 0.48);
    addKeroseneLamp(-12.2, 0.48, 10.6);

    // Armchair
    const chair = new THREE.Group();
    chair.position.set(-5.4, 0, 11.8);
    chair.rotation.y = 0.45;
    const cs = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.92), maroonMat);
    cs.position.y = 0.24;
    const cb = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.22), maroonMat);
    cb.position.set(0, 0.66, 0.35);
    chair.add(cs, cb);
    group.add(chair);

    // Side cabinet + portrait
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.1, 1.48), woodMat);
    cab.position.set(-3.72, 0.55, 3.8);
    group.add(cab);
    addCandle(-3.72, 1.1, 3.4, 0.16);
    addPortrait(-3.2, 2.2, 3.8, -Math.PI / 2, 0.92, 0.7, tex.cultPhoto, false);

    // Vintage Gramophone cabinet & flaring brass horn
    const gg = new THREE.Group();
    gg.position.set(GRAMOPHONE_POS.x, 0, GRAMOPHONE_POS.z);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.82, 0.82), woodMat);
    stand.position.y = 0.41;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.52), trimMat);
    box.position.y = 0.91;
    gramoDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.015, 18),
      new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.25, metalness: 0.4 })
    );
    gramoDisc.position.y = 1.01;
    const horn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.04, 0.56, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xc99c42,
        roughness: 0.32,
        metalness: 0.84,
        side: THREE.DoubleSide,
      })
    );
    horn.position.set(-0.08, 1.38, -0.05);
    horn.rotation.set(0.55, 0.3, -0.68);
    gg.add(stand, box, gramoDisc, horn);
    group.add(gg);
    addCandle(GRAMOPHONE_POS.x + 0.28, 0.82, GRAMOPHONE_POS.z + 0.28, 0.14);
  }

  // ==================== 8. NW MOTHER'S ROOM (KAMAR IBU) ====================
  {
    // Iconic four-poster teak bed with billowing translucent mosquito net (kelambu)
    const bg = new THREE.Group();
    bg.position.set(-12.6, 0, -8.8);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.42, 1.85), woodMat);
    frame.position.y = 0.28;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.24, 1.72), clothWhiteMat);
    mattress.position.y = 0.58;
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.08, 1.74),
      new THREE.MeshStandardMaterial({ color: 0x8e8474, roughness: 0.95 })
    );
    blanket.position.set(0.32, 0.72, 0);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.15, 0.82), clothWhiteMat);
    pillow.position.set(-0.88, 0.76, 0);
    bg.add(frame, mattress, blanket, pillow);

    // 4 tall teak canopy posts
    const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.55, 8);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(postGeo, trimMat);
        p.position.set(sx * 1.2, 1.275, sz * 0.88);
        bg.add(p);
      }
    }
    const topRail1 = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.07, 0.07), trimMat);
    topRail1.position.set(0, 2.52, 0.88);
    const topRail2 = topRail1.clone();
    topRail2.position.z = -0.88;
    bg.add(topRail1, topRail2);

    // Sheer mosquito net canopy
    mosquitoCurtain = new THREE.Group();
    mosquitoCurtain.position.y = 2.48;
    const netMat = new THREE.MeshBasicMaterial({
      map: tex.mosquitoNet,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const netFront = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.85), netMat);
    netFront.position.set(0, -0.92, 0.86);
    const netSide = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.85), netMat);
    netSide.rotation.y = Math.PI / 2;
    netSide.position.set(1.18, -0.92, 0);
    mosquitoCurtain.add(netFront, netSide);
    bg.add(mosquitoCurtain);
    group.add(bg);

    // Nightstand (holds Relic: Brass Bell / Lonceng Ibu)
    const ns = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.74, 0.68), woodMat);
    ns.position.set(-6.1, 0.37, -9.8);
    group.add(ns);
    addCandle(-6.32, 0.74, -9.95, 0.17);

    // Self-rocking wooden rocking chair!
    rockingChair = new THREE.Group();
    // Rails must sit flat on the floor; the 0.08 lift made the whole chair hover.
    rockingChair.position.set(-5.2, 0, -3.4);
    rockingChair.rotation.y = -0.5;
    const rSeat = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.6), woodMat);
    rSeat.position.y = 0.42;
    const rBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.06), woodMat);
    rBack.position.set(0, 0.79, -0.27);
    rBack.rotation.x = -0.14;
    for (const sx of [-0.27, 0.27]) {
      const runnerRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.94), trimMat);
      // BoxGeometry is centred on the origin: +0.025 keeps the rail on top of
      // the floor instead of half-sunk into it.
      runnerRail.position.set(sx, 0.025, 0);
      const lf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), woodMat);
      lf.position.set(sx, 0.21, 0.22);
      const lb = lf.clone();
      lb.position.z = -0.22;
      rockingChair.add(runnerRail, lf, lb);
    }
    rockingChair.add(rSeat, rBack);
    group.add(rockingChair);

    // Vanity dresser with dark mirror
    const van = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.86, 1.48), woodMat);
    van.position.set(-3.7, 0.43, -3.2);
    group.add(van);
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 1.12, 0.82),
      new THREE.MeshStandardMaterial({ color: 0x26323c, roughness: 0.12, metalness: 0.88 })
    );
    mirror.position.set(-3.42, 1.54, -3.2);
    group.add(mirror);
    addCandle(-3.7, 0.86, -2.7, 0.14);

    addPortrait(-5.4, 2.2, -10.62, 0, 0.88, 1.16, tex.portraitNormal, true);
  }

  // ==================== 9. SE OLD KITCHEN (DAPUR TUA) ====================
  addHangingLamp(9.2, 7.6, 0xd8c87e);
  {
    // Tiled masonry stove counter (sits south of East Gallery doorway!)
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.92, 3.55),
      new THREE.MeshStandardMaterial({
        map: tex.cloneRepeat(tex.kitchenTile, 2, 1),
        roughness: 0.65,
      })
    );
    counter.position.set(13.9, 0.46, 11.2);
    group.add(counter);
    for (const pz of [10.0, 11.2, 12.4]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.13, 0.24, 10),
        ironMat
      );
      pot.position.set(13.8, 1.04, pz);
      group.add(pot);
    }
    addKeroseneLamp(13.75, 0.92, 10.6);

    // Butcher/prep table (holds Relic: Casket Key / Kunci Besi)
    addTable(12.6, 3.8, 1.6, 0.94, 0.86);
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x7d3a32, roughness: 0.95 })
    );
    cloth.rotation.x = -Math.PI / 2;
    cloth.position.set(12.6, 0.865, 3.8);
    group.add(cloth);
    addCandle(12.0, 0.86, 3.62, 0.15);

    // Swaying hanging iron pot rack above prep table
    potRack = new THREE.Group();
    potRack.position.set(12.6, CEILING_HEIGHT, 3.8);
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.48), ironMat);
    rackBar.position.y = -1.25;
    potRack.add(rackBar);
    for (const rx of [-0.45, 0, 0.45]) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10), ironMat);
      pan.rotation.z = Math.PI / 2;
      pan.position.set(rx, -1.54, 0);
      potRack.add(pan);
    }
    group.add(potRack);

    // Traditional terracotta water jar (gentong)
    const jar = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b3a26, roughness: 0.82 })
    );
    jar.scale.set(1, 1.25, 1);
    jar.position.set(4.3, 0.5, 3.6);
    group.add(jar);

    // Rustic side dining table
    addTable(5.8, 11.6, 1.5, 0.95, 0.78);
    addCandle(5.8, 0.78, 11.6, 0.14);
  }

  // ==================== 10. NE CULT STUDY (RUANG PUSAKA) ====================
  {
    // Occult ritual sigil painted on the floor
    const sigil = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 4.2),
      new THREE.MeshBasicMaterial({
        map: tex.occultSigil,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    sigil.rotation.x = -Math.PI / 2;
    sigil.position.set(6.4, 0.018, -6.3);
    group.add(sigil);

    // Cult Altar draped in batik cloth (holds Relic: Ritual Keris)
    const altar = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.92, 0.86), woodMat);
    altar.position.set(5.8, 0.46, -9.8);
    group.add(altar);
    const drape = new THREE.Mesh(
      new THREE.BoxGeometry(1.74, 0.94, 0.88),
      new THREE.MeshStandardMaterial({ map: tex.batikRug, roughness: 0.9 })
    );
    drape.position.set(5.8, 0.46, -9.8);
    group.add(drape);

    // Cluster of flickering altar candles
    addCandle(5.0, 0.93, -9.75, 0.24, 1.1);
    addCandle(5.2, 0.93, -9.62, 0.15, 0.95);
    addCandle(6.6, 0.93, -9.75, 0.22, 1.1);
    addCandle(6.4, 0.93, -9.62, 0.16, 0.95);
    addCandle(4.6, 0.0, -6.3, 0.18);
    addCandle(8.2, 0.0, -6.3, 0.16);

    // Giant looming portrait of AMENA above the altar
    addPortrait(5.8, 2.38, -10.62, 0, 1.44, 1.85, tex.portraitNormal, true);

    // Towering dusty bookshelves
    const addShelf = (x: number, z: number, rotY: number, w: number) => {
      const sg = new THREE.Group();
      sg.position.set(x, 0, z);
      sg.rotation.y = rotY;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w, 2.75, 0.58), woodMat);
      back.position.y = 1.375;
      sg.add(back);
      const bookColors = [0x3b1f1c, 0x263028, 0x4b3b24, 0x252230];
      for (let row = 0; row < 4; row++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.82, 0.3, 0.16),
          new THREE.MeshStandardMaterial({ color: bookColors[row], roughness: 0.9 })
        );
        book.position.set(0, 0.5 + row * 0.58, 0.22);
        sg.add(book);
      }
      group.add(sg);
    };
    addShelf(14.1, -8.8, -Math.PI / 2, 2.05);
    addShelf(3.7, -3.2, Math.PI / 2, 1.85);

    // Creepy wrapped white burial shroud bundle leaning in East Cloister corner
    const bundle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 1.4, 6, 10),
      new THREE.MeshStandardMaterial({ map: tex.amenaShroud, roughness: 0.95 })
    );
    bundle.position.set(17.1, 0.86, -13.1);
    bundle.rotation.set(0.18, 0, 0.16);
    group.add(bundle);
  }

  // ==================== 11. FIVE HIDING WARDROBES (LEMARI) ====================
  const wardrobeDoorMat = new THREE.MeshStandardMaterial({
    map: tex.wardrobeDoor,
    roughness: 0.62,
    metalness: 0.08,
  });
  for (const w of WARDROBES) {
    const wg = new THREE.Group();
    wg.position.set(w.x, 0, w.z);
    // In local space, front doors face -Z so yaw=0 faces -Z
    wg.rotation.y = w.yaw;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.34, 2.38, 0.78), woodMat);
    body.position.y = 1.19;
    wg.add(body);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.14, 0.86), trimMat);
    crown.position.y = 2.42;
    wg.add(crown);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 2.28), wardrobeDoorMat);
    front.position.set(0, 1.18, -0.395);
    front.rotation.y = Math.PI;
    wg.add(front);
    // Subtle brass latch glint so players quickly recognize hiding spots in the dark
    addGlow(wg, 0, 1.15, -0.44, 0.28, 0xd8b46a, 0.32);
    group.add(wg);
  }

  // ==================== 12. NORTH RAINY COURTYARD & CURSED WELL ====================
  {
    const wg = new THREE.Group();
    wg.position.set(WELL_POS.x, 0, WELL_POS.z);
    const wellBrickMat = new THREE.MeshStandardMaterial({
      map: tex.cloneRepeat(tex.mossyBrick, 3, 1),
      bumpMap: tex.mossyBrickBump,
      bumpScale: 0.03,
      roughness: 0.8,
    });
    const wallOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.96, 1.02, 0.92, 16, 1, true),
      wellBrickMat
    );
    wallOuter.position.y = 0.46;
    const wallInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 0.92, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x05080b, side: THREE.BackSide })
    );
    wallInner.position.y = 0.46;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.14, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b4038, roughness: 0.85 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.92;
    wg.add(wallOuter, wallInner, rim);

    // Abyssal glistening water
    wellWaterMat = new THREE.MeshBasicMaterial({ color: 0x1b3a4f });
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.75, 16), wellWaterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.45;
    wg.add(water);

    // Wooden A-frame roof & hanging bucket
    for (const sx of [-0.88, 0.88]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.65, 0.14), trimMat);
      post.position.set(sx, 1.7, 0);
      wg.add(post);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 8), woodMat);
    cross.rotation.z = Math.PI / 2;
    cross.position.y = 2.05;
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 1.15, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b5c42, roughness: 0.95 })
    );
    rope.position.y = 1.48;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 10), woodMat);
    bucket.position.y = 0.92;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.55, 0.72, 4),
      new THREE.MeshStandardMaterial({ color: 0x261f1a, roughness: 0.88 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.75;
    wg.add(cross, rope, bucket, roof);

    // Ritual seal ring around well (lights up once every relic is held!)
    wellSealRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.38, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff5a36,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    wellSealRing.rotation.x = -Math.PI / 2;
    wellSealRing.position.y = 0.03;
    wg.add(wellSealRing);

    wellGlow = addGlow(wg, 0, 1.15, 0, 2.2, 0x6fa8dc, 0.35);
    group.add(wg);
    addKeroseneLamp(WELL_POS.x + 0.65, 1.02, WELL_POS.z + 0.56);

    // Amena's fresh grave + 2 weathered Javanese nisan gravestones
    const addGrave = (x: number, z: number, isAmena: boolean) => {
      const gg = new THREE.Group();
      gg.position.set(x, 0, z);
      const mound = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.2, 1.75),
        new THREE.MeshStandardMaterial({ color: isAmena ? 0x2a1e16 : 0x293024, roughness: 0.95 })
      );
      mound.position.y = 0.1;
      gg.add(mound);
      const stone = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, isAmena ? 0.92 : 0.72, 0.14),
        new THREE.MeshStandardMaterial({
          map: isAmena ? tex.graveAmena : null,
          color: isAmena ? 0xffffff : 0x4b5046,
          roughness: 0.85,
        })
      );
      stone.position.set(0, isAmena ? 0.52 : 0.42, -0.72);
      gg.add(stone);
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.42, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x43483f, roughness: 0.88 })
      );
      foot.position.set(0, 0.25, 0.72);
      gg.add(foot);
      if (isAmena) {
        // Scattered white jasmine/frangipani & red rose offering petals (kembang)
        for (let p = 0; p < 16; p++) {
          const pet = new THREE.Mesh(
            new THREE.CircleGeometry(0.035, 5),
            new THREE.MeshBasicMaterial({ color: p % 3 === 0 ? 0x8e2420 : 0xdcd6c4 })
          );
          pet.rotation.x = -Math.PI / 2;
          pet.position.set((Math.random() - 0.5) * 0.65, 0.21, (Math.random() - 0.5) * 1.25);
          gg.add(pet);
        }
      }
      group.add(gg);
    };
    addGrave(-10.5, -20.8, true);
    addGrave(-13.4, -23.0, false);
    addGrave(-7.8, -24.2, false);

    // Rusted barrel near East courtyard corner
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.92, 12), ironMat);
    barrel.position.set(16.5, 0.46, -16.8);
    group.add(barrel);

    // Glowing hazy moon in stormy northern sky
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 24),
      new THREE.MeshBasicMaterial({ color: 0xd9e8f8, fog: false })
    );
    moon.position.set(-10, 18, -56);
    moon.lookAt(0, 2, -16);
    group.add(moon);
    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex.glowSprite,
        color: 0x7eaad6,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    moonHalo.position.copy(moon.position);
    moonHalo.scale.set(18, 18, 1);
    group.add(moonHalo);

    // Exterior spooky tropical plantation silhouettes.
    // The two east trees that used to stand at (21.2, ±7.8) were removed: the
    // annex rooms were built over their footprints, leaving a 1.1 m trunk
    // rising through the floor and through the 4 m ceiling of each new room.
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x171c15, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x1a281a,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const treeCoords: [number, number, number][] = [
      [-21.5, -31.0, 1.4],
      [-12.0, -31.8, 1.2],
      [-2.8, -32.2, 1.5],
      [6.8, -31.5, 1.3],
      [16.5, -31.0, 1.4],
      [-21.5, -21.0, 1.2],
      [21.5, -21.5, 1.25],
      [-21.2, -7.8, 1.1],
      [-21.2, 6.8, 1.15],
    ];
    for (const [tx, tz, sc] of treeCoords) {
      const tg = new THREE.Group();
      tg.position.set(tx, 0, tz);
      tg.scale.setScalar(sc);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 6.8, 7), trunkMat);
      trunk.position.y = 3.4;
      trunk.rotation.z = (Math.random() - 0.5) * 0.14;
      tg.add(trunk);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 3.1), leafMat);
        frond.position.set(Math.cos(a) * 1.2, 6.2 - (f % 2) * 0.45, Math.sin(a) * 1.2);
        frond.rotation.y = -a + Math.PI / 2;
        frond.rotation.x = 1.05;
        tg.add(frond);
      }
      group.add(tg);
    }

    // Low drifting courtyard mist sprites across the expanded yard
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex.mistSprite,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
      );
      const bx = -14.0 + (i % 5) * 7.0;
      const bz = -16.8 - Math.floor(i / 5) * 6.8;
      sp.position.set(bx, 0.85, bz);
      sp.scale.set(8.6, 2.8, 1);
      group.add(sp);
      mistSprites.push({ sprite: sp, baseX: bx, baseZ: bz, phase: i * 1.3 });
    }
  }

  // ==================== 13. VISIBLE 3D FALLING RAIN (INSTANCED STREAKS + SPLASH RIPPLES) ====================
  // Uses real volumetric thin streak meshes instead of 1px WebGL lines so rain is unmistakably visible!
  const rainCount = isMobile ? 280 : 520;
  const rainDropGeo = new THREE.CylinderGeometry(0.012, 0.008, 0.68, 4, 1, true);
  const rainDropMat = new THREE.MeshBasicMaterial({
    color: 0xc8e4ff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rainLines = new THREE.InstancedMesh(rainDropGeo, rainDropMat, rainCount);
  rainLines.frustumCulled = false; // never vanish when looking across courtyard/windows

  const rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  const spawnDrop = (i: number, randomY: boolean) => {
    // 78% fill the open rainy courtyard; 22% streak down just outside the flanking gallery windows!
    const zone = i / rainCount;
    let x: number;
    let z: number;
    if (zone < 0.78) {
      x = -17.8 + Math.random() * 35.6;
      z = -28.0 + Math.random() * 14.2;
    } else if (zone < 0.89) {
      x = -19.2 + Math.random() * 1.1; // outside West Gallery windows
      z = -14.0 + Math.random() * 28.0;
    } else {
      x = 18.1 + Math.random() * 1.1; // outside East Gallery windows
      z = -14.0 + Math.random() * 28.0;
    }
    const y = randomY ? Math.random() * 9.5 : 8.8 + Math.random() * 2.2;
    const speed = 13.0 + Math.random() * 5.0;
    if (rainDrops[i]) {
      rainDrops[i].x = x;
      rainDrops[i].y = y;
      rainDrops[i].z = z;
      rainDrops[i].speed = speed;
    } else {
      rainDrops.push({ x, y, z, speed });
    }
  };
  const rainDummy = new THREE.Object3D();
  for (let i = 0; i < rainCount; i++) {
    spawnDrop(i, true);
    rainDummy.position.set(rainDrops[i].x, rainDrops[i].y, rainDrops[i].z);
    rainDummy.rotation.set(0.05, 0, -0.09); // windswept storm slant
    rainDummy.updateMatrix();
    rainLines.setMatrixAt(i, rainDummy.matrix);
  }
  rainLines.instanceMatrix.needsUpdate = true;
  group.add(rainLines);

  // Expanding splash ripple rings on the wet courtyard flagstones
  const rippleCount = isMobile ? 16 : 28;
  const rippleGeo = new THREE.RingGeometry(0.14, 0.175, 16);
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xaad0ee,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rippleMeshes: { mesh: THREE.Mesh; phase: number; speed: number }[] = [];
  for (let i = 0; i < rippleCount; i++) {
    const rm = new THREE.Mesh(rippleGeo, rippleMat.clone());
    rm.position.set(-14.5 + Math.random() * 29, 0.025, -26.8 + Math.random() * 12.2);
    group.add(rm);
    rippleMeshes.push({ mesh: rm, phase: Math.random(), speed: 1.0 + Math.random() * 0.8 });
  }

  // ==================== 14. COLLECTIBLE CURSED RELICS ====================
  for (const r of RELICS) {
    const rg = new THREE.Group();
    rg.position.set(r.x, r.y, r.z);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xe6be62,
      emissive: 0x9c6514,
      emissiveIntensity: 0.85,
      metalness: 0.85,
      roughness: 0.22,
    });

    if (r.id === 'bell') {
      // Ornate cursed ritual handbell with flared rim, crimson band & clapper
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.108, 0.16, 14), glowMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.013, 6, 14), glowMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.08;
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.088, 0.008, 5, 14),
        new THREE.MeshBasicMaterial({ color: 0xb02218 })
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.03;
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), glowMat);
      clapper.position.y = -0.1;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.16, 8), woodMat);
      handle.position.y = 0.14;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), glowMat);
      finial.position.y = 0.23;
      rg.add(cup, rim, band, clapper, handle, finial);
    } else if (r.id === 'vinyl') {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20),
        new THREE.MeshStandardMaterial({
          color: 0x121015,
          emissive: 0x521d0c,
          emissiveIntensity: 0.65,
          roughness: 0.18,
          metalness: 0.68,
        })
      );
      disc.rotation.x = Math.PI / 2 - 0.35;
      const groove = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.005, 5, 22), glowMat);
      groove.position.copy(disc.position);
      groove.rotation.x = -0.35;
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.072, 0.072, 0.026, 14),
        new THREE.MeshBasicMaterial({ color: 0xc92e1e })
      );
      label.rotation.copy(disc.rotation);
      rg.add(disc, groove, label);
    } else if (r.id === 'keris') {
      // Sculpted wavy 5-luk Javanese ceremonial dagger with glowing crimson edge
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.14, 8), glowMat);
      hilt.position.set(0.012, 0.17, 0);
      hilt.rotation.z = -0.18;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.044), glowMat);
      guard.position.y = 0.095;
      const bladeGeo = new THREE.BoxGeometry(0.056, 0.38, 0.016, 2, 14, 1);
      const bp = bladeGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const y = bp.getY(i); // -0.19 .. 0.19
        const t = (0.19 - y) / 0.38; // 0 hilt -> 1 tip
        bp.setX(i, bp.getX(i) * (1 - t * 0.85) + Math.sin(t * Math.PI * 5) * 0.022 * (1 - t * 0.25));
      }
      bladeGeo.computeVertexNormals();
      const blade = new THREE.Mesh(
        bladeGeo,
        new THREE.MeshStandardMaterial({
          color: 0xd9cbb8,
          emissive: 0xa62014,
          emissiveIntensity: 0.95,
          metalness: 0.92,
          roughness: 0.18,
        })
      );
      blade.position.y = -0.095;
      rg.add(hilt, guard, blade);
    } else if (r.id === 'mirror') {
      // Antique hand mirror: tarnished silver frame, hairline crack across the glass
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 30), glowMat);
      const glass = new THREE.Mesh(
        new THREE.CircleGeometry(0.17, 30),
        new THREE.MeshStandardMaterial({
          color: 0xbfd6ea,
          emissive: 0x4f6f96,
          emissiveIntensity: 0.5,
          roughness: 0.12,
          metalness: 0.4,
          side: THREE.DoubleSide,
        })
      );
      glass.rotation.x = Math.PI / 2 - 0.14;
      const crack = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.28, 0.012), glowMat);
      crack.rotation.z = 0.45;
      crack.position.set(0.02, 0.04, 0.03);
      rg.add(frame, glass, crack);
    } else if (r.id === 'diary') {
      // Leather ledger of names, pages fanned and bound with waxed cord
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.36, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.9 })
      );
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.3, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xc9bda4, roughness: 0.8 })
      );
      pages.rotation.z = -0.06;
      pages.position.y = 0.02;
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 10), glowMat);
      cord.position.set(-0.1, 0.0, 0.03);
      rg.add(cover, pages, cord);
    } else {
      // Ornate gothic casket key with skull-ring bow & cross-ward teeth
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 7, 14), glowMat);
      bow.position.y = 0.11;
      const innerCross = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.016), glowMat);
      innerCross.position.y = 0.11;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.015, 0.26, 7), glowMat);
      shaft.position.y = -0.04;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.01, 5, 10), glowMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.03;
      const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.068, 0.02), glowMat);
      teeth.position.set(0.044, -0.12, 0);
      rg.add(bow, innerCross, shaft, collar, teeth);
    }

    const halo = addGlow(rg, 0, 0.02, 0, 0.95, 0xffbe55, 0.72);
    rg.userData.baseY = r.y + 0.12;
    group.add(rg);
    relicMeshes.set(r.id, rg);
    relicHalos.set(r.id, halo);
  }

  // ==================== 15. STATE & ANIMATION HANDLES ====================
  const setRelicCollected = (id: RelicId, collected: boolean) => {
    const m = relicMeshes.get(id);
    if (m) m.visible = !collected;
  };

  const setPortraitsCursed = (cursed: boolean) => {
    for (let i = 0; i < portraitMeshes.length; i++) {
      const p = portraitMeshes[i];
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.map = cursed ? tex.portraitCursed : tex.portraitNormal;
      mat.needsUpdate = true;
      p.frame.rotation.z = cursed ? (i % 2 === 0 ? 0.11 : -0.09) : p.baseRotZ;
    }
  };

  const setStageVisuals = (stage: ObjectiveStage, collectedCount: number) => {
    // Update the 4 ritual locks on the Front Door
    doorLocks.forEach((lock, idx) => {
      const mat = lock.material as THREE.MeshStandardMaterial;
      const broken = idx < collectedCount;
      mat.emissive.setHex(broken ? 0x3fa368 : 0xaa2618);
      mat.emissiveIntensity = broken ? 0.45 : 0.95;
    });

    if (stage === 'relics') {
      doorChains.visible = true;
      (doorEscapeGlow.material as THREE.SpriteMaterial).opacity = 0;
      wellLight.color.setHex(0x7ab4e0);
      wellWaterMat.color.setHex(0x1b3a4f);
      (wellGlow.material as THREE.SpriteMaterial).color.setHex(0x6fa8dc);
      (wellGlow.material as THREE.SpriteMaterial).opacity = 0.35;
      (wellSealRing.material as THREE.MeshBasicMaterial).opacity = 0;
    } else if (stage === 'well') {
      doorChains.visible = true;
      (doorEscapeGlow.material as THREE.SpriteMaterial).opacity = 0;
      wellLight.color.setHex(0xff6b3d);
      wellWaterMat.color.setHex(0x7a1a12);
      (wellGlow.material as THREE.SpriteMaterial).color.setHex(0xff6a38);
      (wellGlow.material as THREE.SpriteMaterial).opacity = 0.85;
      (wellSealRing.material as THREE.MeshBasicMaterial).opacity = 0.72;
    } else {
      // Escape! Chains vanish, front door glows with dawn/moonlight freedom
      doorChains.visible = false;
      (doorEscapeGlow.material as THREE.SpriteMaterial).opacity = 0.85;
      wellLight.color.setHex(0xd8e8ff);
      wellWaterMat.color.setHex(0x284052);
      (wellGlow.material as THREE.SpriteMaterial).color.setHex(0xbad8ff);
      (wellGlow.material as THREE.SpriteMaterial).opacity = 0.3;
      (wellSealRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  };

  let lastMoonBright = false;
  const update = (
    dt: number,
    time: number,
    amenaX: number,
    amenaZ: number,
    lightning: number,
    gramoPlaying: boolean,
    stage: ObjectiveStage,
    flickerBurst: number,
    skipRain = false
  ) => {
    // Lightning floods sky/moonlight dramatically (only mutate color on transition)
    hemiLight.intensity = 0.72 + lightning * 1.45;
    moonLight.intensity = 0.95 + lightning * 3.8;
    const moonBright = lightning > 0.25;
    if (moonBright !== lastMoonBright) {
      lastMoonBright = moonBright;
      moonLight.color.setHex(moonBright ? 0xd8ecff : 0x95bee8);
    }

    // Room lights gently flicker; sputter violently when Amena is close!
    for (const fl of flickerLights) {
      const dx = fl.x - amenaX;
      const dz = fl.z - amenaZ;
      const d2 = dx * dx + dz * dz;
      const near = d2 < 90.25 ? 1 - Math.sqrt(d2) / 9.5 : 0;
      let mult =
        1 +
        Math.sin(time * fl.speed + fl.phase) * fl.amount +
        Math.sin(time * fl.speed * 2.7 + fl.phase) * fl.amount * 0.4;
      if (near > 0.05 || flickerBurst > 0.01) {
        const power = Math.max(near, flickerBurst);
        const glitch = Math.sin(time * 29 + fl.phase * 3) * Math.cos(time * 17 + fl.phase);
        if (glitch < -0.15) mult *= 1 - power * 0.78;
      }
      if (fl.light === wellLight && stage === 'well') {
        mult *= 1.35 + Math.sin(time * 4) * 0.25;
      }
      fl.light.intensity = Math.max(0.25, fl.base * mult);
    }

    // Swinging hanging lamps
    for (const sl of swingingLamps) {
      sl.pivot.rotation.z = Math.sin(time * 1.15 + sl.phase) * 0.045;
      sl.pivot.rotation.x = Math.cos(time * 0.9 + sl.phase) * 0.025;
    }

    // Candle flames
    for (const cf of candleFlames) {
      const s = 0.88 + Math.sin(time * 11 + cf.phase) * 0.14;
      cf.mesh.scale.set(1, s, 1);
      cf.mesh.position.y = cf.baseY + (s - 1) * 0.02;
    }

    // Creepy self-rocking chair in Mother's Room
    rockingChair.rotation.x = Math.sin(time * 1.65) * 0.14;

    // Mosquito net gentle draft sway
    mosquitoCurtain.rotation.z = Math.sin(time * 0.85) * 0.022;

    // Grandfather clock pendulum
    clockPendulum.rotation.z = Math.sin(time * Math.PI) * 0.18;

    // Gramophone spinning vinyl
    if (gramoPlaying) {
      gramoDisc.rotation.y += dt * 2.4;
    }

    // Kitchen hanging pots
    potRack.rotation.z = Math.sin(time * 0.95) * 0.03;

    // Floating rotating relics
    relicMeshes.forEach((rg, id) => {
      if (!rg.visible) return;
      rg.rotation.y = time * 1.3;
      rg.position.y = (rg.userData.baseY as number) + Math.sin(time * 2.4) * 0.045;
      const halo = relicHalos.get(id);
      if (halo) {
        const sc = 0.88 + Math.sin(time * 3.2) * 0.14;
        halo.scale.set(sc, sc, 1);
      }
    });

    if (stage === 'well') {
      const pulse = 0.48 + Math.sin(time * 4.2) * 0.28;
      (wellSealRing.material as THREE.MeshBasicMaterial).opacity = pulse;
      wellGlow.scale.setScalar(2.4 + Math.sin(time * 4.2) * 0.45);
    } else if (stage === 'escape') {
      (doorEscapeGlow.material as THREE.SpriteMaterial).opacity =
        0.65 + Math.sin(time * 4.5) * 0.22;
    }

    // Courtyard mist drift
    for (const ms of mistSprites) {
      ms.sprite.position.x = ms.baseX + Math.sin(time * 0.22 + ms.phase) * 1.2;
      ms.sprite.position.z = ms.baseZ + Math.cos(time * 0.18 + ms.phase) * 0.5;
    }

    // Continuous 3D falling rain streaks (ALWAYS animating so courtyard & windows always pour!)
    void skipRain;
    for (let i = 0; i < rainCount; i++) {
      const d = rainDrops[i];
      d.y -= d.speed * dt;
      d.x -= d.speed * dt * 0.09;
      if (d.y < 0.0) {
        spawnDrop(i, false);
      }
      rainDummy.position.set(d.x, d.y, d.z);
      rainDummy.rotation.set(0.05, 0, -0.09);
      rainDummy.updateMatrix();
      rainLines.setMatrixAt(i, rainDummy.matrix);
    }
    rainLines.instanceMatrix.needsUpdate = true;

    // Expanding raindrop splash ripples on wet courtyard flagstones
    for (const r of rippleMeshes) {
      r.phase = (r.phase + dt * r.speed) % 1;
      const sc = 0.25 + r.phase * 2.2;
      r.mesh.scale.set(sc, 1, sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - r.phase) * 0.45;
    }
  };

  const reset = () => {
    for (const r of RELICS) setRelicCollected(r.id, false);
    setPortraitsCursed(false);
    setStageVisuals('relics', 0);
  };

  // ==================== PERFORMANCE: FREEZE STATIC TRANSFORMS + MERGE STATIC MESHES ====================
  // Mark animated/dynamic roots so we don't merge or freeze them.
  const animatedRoots = new Set<THREE.Object3D>();
  const markAnimated = (obj: THREE.Object3D | undefined | null) => {
    if (!obj) return;
    animatedRoots.add(obj);
    obj.traverse((c) => animatedRoots.add(c));
  };
  for (const l of swingingLamps) markAnimated(l.pivot);
  for (const cf of candleFlames) markAnimated(cf.mesh);
  for (const [, rg] of relicMeshes) markAnimated(rg);
  for (const p of portraitMeshes) {
    markAnimated(p.mesh);
    markAnimated(p.frame);
  }
  for (const ms of mistSprites) markAnimated(ms.sprite);
  markAnimated(clockPendulum);
  markAnimated(rockingChair);
  markAnimated(gramoDisc);
  markAnimated(potRack);
  markAnimated(mosquitoCurtain);
  markAnimated(doorEscapeGlow!);
  markAnimated(wellSealRing!);
  markAnimated(wellGlow!);
  markAnimated(doorChains);
  for (const dl of doorLocks) markAnimated(dl);
  markAnimated(rainLines);
  for (const r of rippleMeshes) markAnimated(r.mesh);

  group.updateMatrixWorld(true);

  // Merge static meshes by material to slash draw calls (big mobile FPS win).
  const buckets = new Map<string, THREE.Mesh[]>();
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (animatedRoots.has(mesh)) return;
    // skip if any ancestor is animated
    let p: THREE.Object3D | null = mesh.parent;
    let skip = false;
    while (p) {
      if (animatedRoots.has(p)) {
        skip = true;
        break;
      }
      p = p.parent;
    }
    if (skip) return;
    const mat = mesh.material;
    if (Array.isArray(mat)) return;
    const geom = mesh.geometry as THREE.BufferGeometry;
    if (!geom || !geom.attributes.position) return;
    // Only merge plain geometries with compatible attributes
    const attrs = Object.keys(geom.attributes).sort().join(',');
    const key = (mat as THREE.Material).uuid + '|' + (geom.index ? 'i' : 'n') + '|' + attrs;
    const arr = buckets.get(key);
    if (arr) arr.push(mesh);
    else buckets.set(key, [mesh]);
  });

  const mergedMeshes: THREE.Mesh[] = [];
  buckets.forEach((meshes) => {
    if (meshes.length < 2) return;
    const mat = meshes[0].material as THREE.Material;
    const geoms: THREE.BufferGeometry[] = [];
    for (const m of meshes) {
      // make sure world matrix is current
      m.updateMatrixWorld(true);
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      // strip morph attributes if any
      delete (g as any).morphAttributes;
      geoms.push(g);
    }
    try {
      const merged = BufferGeometryUtils.mergeGeometries(geoms, false);
      if (merged) {
        merged.computeBoundingSphere();
        const mm = new THREE.Mesh(merged, mat);
        mm.matrixAutoUpdate = false;
        mm.updateMatrix();
        mm.frustumCulled = true;
        mergedMeshes.push(mm);
        // remove originals
        for (const m of meshes) {
          if (m.parent) m.parent.remove(m);
          m.geometry.dispose();
        }
      }
    } catch {
      // If merge fails for this bucket, leave originals as-is.
    }
    for (const g of geoms) g.dispose();
  });

  for (const m of mergedMeshes) group.add(m);

  // Freeze transforms on remaining static meshes/lines.
  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    const anyObj = obj as any;
    if (!anyObj.isMesh && !anyObj.isLineSegments && !anyObj.isLine) return;
    if (animatedRoots.has(obj)) return;
    let p: THREE.Object3D | null = obj.parent;
    let skip = false;
    while (p) {
      if (animatedRoots.has(p)) {
        skip = true;
        break;
      }
      p = p.parent;
    }
    if (skip) return;
    obj.matrixAutoUpdate = false;
  });

  return {
    group,
    hemiLight,
    moonLight,
    wellLight,
    relicMeshes,
    setRelicCollected,
    setStageVisuals,
    setPortraitsCursed,
    update,
    reset,
  };
}
