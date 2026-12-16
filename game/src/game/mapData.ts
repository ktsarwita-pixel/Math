import type {
  BoxCollider,
  NavNode,
  RelicDef,
  RoomDef,
  WallSpec,
  WardrobeDef,
} from './types';

export const CEILING_HEIGHT = 4.0;
export const WALL_THICKNESS = 0.28;
export const COURTYARD_WALL_HEIGHT = 2.85;

// Expanded multi-hallway colonial Rumah Tua (36m × 42m, 6 interconnected corridors!)
export const MAP_BOUNDS = {
  minX: -18.0,
  maxX: 24.0,
  minZ: -28.0,
  maxZ: 14.0,
};

export const PLAYER_SPAWN = {
  x: 0,
  z: 11.4,
  yaw: 0, // looking toward -Z (down the Grand Hall)
};

export const WELL_POS = { x: 0, z: -21.2 };
export const FRONT_DOOR_POS = { x: 0, z: 13.85 };
export const GRAMOPHONE_POS = { x: -13.1, z: 3.6 };
export const CLOCK_POS = { x: 2.52, z: -3.2 };

export const ROOMS: RoomDef[] = [
  // 6 interconnected horror hallways
  {
    id: 'hall',
    name: 'Grand Hall',
    localName: 'Lorong Utama',
    minX: -3.0,
    maxX: 3.0,
    minZ: -10.8,
    maxZ: 14.0,
  },
  {
    id: 'cloister',
    name: 'North Cloister',
    localName: 'Serambi Belakang',
    minX: -18.0,
    maxX: 24.0,
    minZ: -14.0,
    maxZ: -10.8,
  },
  {
    id: 'cross_w',
    name: 'West Cross Hall',
    localName: 'Lorong Barat',
    minX: -14.8,
    maxX: -3.0,
    minZ: -1.8,
    maxZ: 1.8,
  },
  {
    id: 'cross_e',
    name: 'East Cross Hall',
    localName: 'Lorong Timur',
    minX: 3.0,
    maxX: 14.8,
    minZ: -1.8,
    maxZ: 1.8,
  },
  {
    id: 'gallery_w',
    name: 'West Gallery',
    localName: 'Galeri Barat',
    minX: -18.0,
    maxX: -14.8,
    minZ: -10.8,
    maxZ: 14.0,
  },
  {
    id: 'gallery_e',
    name: 'East Gallery',
    localName: 'Galeri Timur',
    minX: 14.8,
    maxX: 18.0,
    minZ: -10.8,
    maxZ: 14.0,
  },
  // East annex wing (new: connecting hall, north chamber, south store room)
  {
    id: 'annex_hall',
    name: 'Annex Hallway',
    localName: 'Lorong Annex',
    minX: 18.0,
    maxX: 24.0,
    minZ: -1.8,
    maxZ: 1.8,
  },
  {
    id: 'annex_n',
    name: 'Annex Chamber',
    localName: 'Ruang Annex',
    minX: 18.0,
    maxX: 24.0,
    minZ: 1.8,
    maxZ: 14.0,
  },
  {
    id: 'annex_s',
    name: 'Store Room',
    localName: 'Gudang',
    minX: 18.0,
    maxX: 24.0,
    minZ: -10.8,
    maxZ: -1.8,
  },
  // 4 main wing rooms
  {
    id: 'parlor',
    name: 'Music Parlor',
    localName: 'Ruang Tamu',
    minX: -14.8,
    maxX: -3.0,
    minZ: 1.8,
    maxZ: 14.0,
  },
  {
    id: 'bedroom',
    name: "Mother's Room",
    localName: 'Kamar Ibu',
    minX: -14.8,
    maxX: -3.0,
    minZ: -10.8,
    maxZ: -1.8,
  },
  {
    id: 'kitchen',
    name: 'Old Kitchen',
    localName: 'Dapur Tua',
    minX: 3.0,
    maxX: 14.8,
    minZ: 1.8,
    maxZ: 14.0,
  },
  {
    id: 'study',
    name: 'Cult Study',
    localName: 'Ruang Pusaka',
    minX: 3.0,
    maxX: 14.8,
    minZ: -10.8,
    maxZ: -1.8,
  },
  // Open-air rainy courtyard
  {
    id: 'courtyard',
    name: 'Well Courtyard',
    localName: 'Halaman Sumur',
    minX: -18.0,
    maxX: 24.0,
    minZ: -28.0,
    maxZ: -14.0,
    outdoor: true,
  },
];

export const WALL_SPECS: WallSpec[] = [
  // South exterior wall (chained Front Door + Gallery end windows)
  {
    id: 'south_ext',
    axis: 'x',
    fixed: 14.0,
    from: -18.0,
    to: 24.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'window', start: -17.1, end: -15.7, sill: 0.95, top: 2.95 },
      { kind: 'frontdoor', start: -1.45, end: 1.45, sill: 0, top: 3.0 },
      { kind: 'window', start: 15.7, end: 17.1, sill: 0.95, top: 2.95 },
      { kind: 'window', start: 20.4, end: 22.6, sill: 0.95, top: 2.95 },
    ],
  },
  // North house wall bordering the wide rainy courtyard (3 courtyard doorways + 4 stormy windows)
  {
    id: 'north_house',
    axis: 'x',
    fixed: -14.0,
    from: -18.0,
    to: 24.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'window', start: -17.1, end: -15.7, sill: 0.95, top: 2.95 },
      { kind: 'door', start: -10.2, end: -7.6, sill: 0, top: 2.85 },
      { kind: 'window', start: -6.2, end: -3.8, sill: 0.95, top: 2.95 },
      { kind: 'door', start: -1.9, end: 1.9, sill: 0, top: 3.1 },
      { kind: 'window', start: 3.8, end: 6.2, sill: 0.95, top: 2.95 },
      { kind: 'door', start: 7.6, end: 10.2, sill: 0, top: 2.85 },
      { kind: 'window', start: 15.7, end: 17.1, sill: 0.95, top: 2.95 },
      { kind: 'window', start: 20.4, end: 22.6, sill: 0.95, top: 2.95 },
    ],
  },
  // West exterior wall (West Gallery flanking windows)
  {
    id: 'west_ext',
    axis: 'z',
    fixed: -18.0,
    from: -14.0,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'window', start: -9.6, end: -6.4, sill: 0.95, top: 2.95 },
      { kind: 'window', start: -1.3, end: 1.3, sill: 0.95, top: 2.95 },
      { kind: 'window', start: 6.0, end: 9.2, sill: 0.95, top: 2.95 },
    ],
  },
  // East exterior wall (East Gallery flanking windows)
  {
    id: 'east_ext',
    axis: 'z',
    fixed: 24.0,
    from: -14.0,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'window', start: -9.6, end: -6.4, sill: 0.95, top: 2.95 },
      { kind: 'window', start: -1.3, end: 1.3, sill: 0.95, top: 2.95 },
      { kind: 'window', start: 6.0, end: 9.2, sill: 0.95, top: 2.95 },
      { kind: 'window', start: 11.0, end: 13.6, sill: 0.95, top: 2.95 },
    ],
  },
  // Grand Hall west wall (stops at -10.8 so North Cloister runs freely across!)
  {
    id: 'hall_west',
    axis: 'z',
    fixed: -3.0,
    from: -10.8,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'door', start: -7.5, end: -5.1, sill: 0, top: 2.85 },
      { kind: 'door', start: -1.3, end: 1.3, sill: 0, top: 2.85 },
      { kind: 'door', start: 6.4, end: 8.8, sill: 0, top: 2.85 },
    ],
  },
  // Grand Hall east wall
  {
    id: 'hall_east',
    axis: 'z',
    fixed: 3.0,
    from: -10.8,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'door', start: -7.5, end: -5.1, sill: 0, top: 2.85 },
      { kind: 'door', start: -1.3, end: 1.3, sill: 0, top: 2.85 },
      { kind: 'door', start: 6.4, end: 8.8, sill: 0, top: 2.85 },
    ],
  },
  // West Gallery inner wall (connects to Mother's Room, West Cross Hall, & Parlor)
  {
    id: 'gallery_w_wall',
    axis: 'z',
    fixed: -14.8,
    from: -10.8,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'door', start: -7.5, end: -5.1, sill: 0, top: 2.85 },
      { kind: 'door', start: -1.3, end: 1.3, sill: 0, top: 2.85 },
      { kind: 'door', start: 6.4, end: 8.8, sill: 0, top: 2.85 },
    ],
  },
  // East Gallery inner wall (connects to Cult Study, East Cross Hall, & Kitchen)
  {
    id: 'gallery_e_wall',
    axis: 'z',
    fixed: 14.8,
    from: -10.8,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [
      { kind: 'door', start: -7.5, end: -5.1, sill: 0, top: 2.85 },
      { kind: 'door', start: -1.3, end: 1.3, sill: 0, top: 2.85 },
      { kind: 'door', start: 6.4, end: 8.8, sill: 0, top: 2.85 },
    ],
  },
  // North Cloister inner walls (separate rear hallway from Mother's Room & Cult Study)
  {
    id: 'cloister_w',
    axis: 'x',
    fixed: -10.8,
    from: -14.8,
    to: -3.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: -10.2, end: -7.6, sill: 0, top: 2.85 }],
  },
  {
    id: 'cloister_e',
    axis: 'x',
    fixed: -10.8,
    from: 3.0,
    to: 14.8,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 7.6, end: 10.2, sill: 0, top: 2.85 }],
  },
  // West Cross Hall walls (dedicated corridor between Parlor & Mother's Room)
  {
    id: 'cross_w_n',
    axis: 'x',
    fixed: -1.8,
    from: -14.8,
    to: -3.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: -10.2, end: -7.6, sill: 0, top: 2.85 }],
  },
  {
    id: 'cross_w_s',
    axis: 'x',
    fixed: 1.8,
    from: -14.8,
    to: -3.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: -10.2, end: -7.6, sill: 0, top: 2.85 }],
  },
  // East Cross Hall walls (dedicated corridor between Kitchen & Cult Study)
  {
    id: 'cross_e_n',
    axis: 'x',
    fixed: -1.8,
    from: 3.0,
    to: 14.8,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 7.6, end: 10.2, sill: 0, top: 2.85 }],
  },
  {
    id: 'cross_e_s',
    axis: 'x',
    fixed: 1.8,
    from: 3.0,
    to: 14.8,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 7.6, end: 10.2, sill: 0, top: 2.85 }],
  },
  // East annex boundaries (gallery side stays open; each room keeps a doorway)
  {
    id: 'annex_n_south',
    axis: 'x',
    fixed: 1.8,
    from: 18.0,
    to: 24.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 20.4, end: 22.6, sill: 0, top: 2.85 }],
  },
  {
    id: 'annex_s_north',
    axis: 'x',
    fixed: -1.8,
    from: 18.0,
    to: 24.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 20.4, end: 22.6, sill: 0, top: 2.85 }],
  },
  {
    id: 'annex_n_wall',
    axis: 'z',
    fixed: 18.0,
    from: 1.8,
    to: 14.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 6.4, end: 8.8, sill: 0, top: 2.85 }],
  },
  {
    id: 'annex_s_wall',
    axis: 'z',
    fixed: 18.0,
    from: -10.8,
    to: -1.8,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: -7.5, end: -5.1, sill: 0, top: 2.85 }],
  },
  {
    id: 'annex_s_south',
    axis: 'x',
    fixed: -10.8,
    from: 18.0,
    to: 24.0,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [{ kind: 'door', start: 20.4, end: 22.6, sill: 0, top: 2.85 }],
  },
  {
    id: 'cloister_east',
    axis: 'z',
    fixed: 24.0,
    from: -14.0,
    to: -10.8,
    height: CEILING_HEIGHT,
    thickness: WALL_THICKNESS,
    material: 'interior',
    openings: [],
  },
  // Courtyard perimeter mossy brick walls
  {
    id: 'cy_north',
    axis: 'x',
    fixed: -28.0,
    from: -18.0,
    to: 24.0,
    height: COURTYARD_WALL_HEIGHT,
    thickness: 0.36,
    material: 'courtyard',
    openings: [],
  },
  {
    id: 'cy_west',
    axis: 'z',
    fixed: -18.0,
    from: -28.0,
    to: -14.0,
    height: COURTYARD_WALL_HEIGHT,
    thickness: 0.36,
    material: 'courtyard',
    openings: [],
  },
  {
    id: 'cy_east',
    axis: 'z',
    fixed: 24.0,
    from: -28.0,
    to: -14.0,
    height: COURTYARD_WALL_HEIGHT,
    thickness: 0.36,
    material: 'courtyard',
    openings: [],
  },
];

export const RELICS: RelicDef[] = [
  {
    id: 'bell',
    name: 'Brass Bell',
    localName: 'Lonceng Ibu',
    roomId: 'bedroom',
    x: -6.1,
    y: 0.88,
    z: -9.8,
    color: '#f5b942',
  },
  {
    id: 'vinyl',
    name: 'Cursed Vinyl',
    localName: 'Piringan Hitam',
    roomId: 'parlor',
    x: -13.1,
    y: 1.02,
    z: 3.6,
    color: '#e89b4c',
  },
  {
    id: 'keris',
    name: 'Ritual Keris',
    localName: 'Keris Pusaka',
    roomId: 'study',
    x: 5.8,
    y: 1.05,
    z: -9.8,
    color: '#ff6e4a',
  },
  {
    id: 'key',
    name: 'Casket Key',
    localName: 'Kunci Besi',
    roomId: 'kitchen',
    x: 12.6,
    y: 0.96,
    z: 3.8,
    color: '#e6c567',
  },
  {
    id: 'mirror',
    name: 'Cracked Mirror',
    localName: 'Cermin Pecah',
    roomId: 'annex_n',
    x: 22.2,
    y: 1.02,
    z: 7.4,
    color: '#c8d6e5',
  },
  {
    id: 'diary',
    name: 'Ledger of Names',
    localName: 'Buku Nama',
    roomId: 'annex_s',
    x: 21.4,
    y: 0.95,
    z: -8.4,
    color: '#b9a0d6',
  },
];

// yaw convention: forward = (-sin(yaw), 0, -cos(yaw))
export const WARDROBES: WardrobeDef[] = [
  {
    id: 'w_parlor',
    x: -8.9,
    z: 13.3,
    yaw: 0,
    facingX: 0,
    facingZ: -1,
    exitX: -8.9,
    exitZ: 12.1,
    peekX: -8.9,
    peekZ: 12.82,
  },
  {
    id: 'w_kitchen',
    x: 8.9,
    z: 13.3,
    yaw: 0,
    facingX: 0,
    facingZ: -1,
    exitX: 8.9,
    exitZ: 12.1,
    peekX: 8.9,
    peekZ: 12.82,
  },
  {
    id: 'w_bedroom',
    x: -14.1,
    z: -3.5,
    yaw: -Math.PI / 2,
    facingX: 1,
    facingZ: 0,
    exitX: -12.9,
    exitZ: -3.5,
    peekX: -13.62,
    peekZ: -3.5,
  },
  {
    id: 'w_study',
    x: 14.1,
    z: -3.5,
    yaw: Math.PI / 2,
    facingX: -1,
    facingZ: 0,
    exitX: 12.9,
    exitZ: -3.5,
    peekX: 13.62,
    peekZ: -3.5,
  },
  {
    id: 'w_gal_w',
    x: -17.3,
    z: 3.6,
    yaw: -Math.PI / 2,
    facingX: 1,
    facingZ: 0,
    exitX: -16.1,
    exitZ: 3.6,
    peekX: -16.82,
    peekZ: 3.6,
  },
  {
    id: 'w_gal_e',
    x: 17.3,
    z: 3.6,
    yaw: Math.PI / 2,
    facingX: -1,
    facingZ: 0,
    exitX: 16.1,
    exitZ: 3.6,
    peekX: 16.82,
    peekZ: 3.6,
  },
  {
    id: 'w_cloister',
    x: -12.6,
    z: -13.3,
    yaw: Math.PI,
    facingX: 0,
    facingZ: 1,
    exitX: -12.6,
    exitZ: -12.1,
    peekX: -12.6,
    peekZ: -12.82,
  },
  {
    // Butted against the annex's west wall (same 0.17 m wall gap as the other
    // wardrobes) instead of standing free in the middle of the chamber.
    id: 'w_annex_n',
    x: 18.7,
    z: 12.6,
    yaw: -Math.PI / 2,
    facingX: 1,
    facingZ: 0,
    exitX: 20.29,
    exitZ: 12.6,
    peekX: 19.18,
    peekZ: 12.6,
  },
  {
    // Door faces into the room (+X) while the 0.78 m carcass depth sits
    // against the west wall.
    id: 'w_annex_s',
    x: 18.7,
    z: -3.5,
    yaw: -Math.PI / 2,
    facingX: 1,
    facingZ: 0,
    exitX: 20.29,
    exitZ: -3.5,
    peekX: 19.18,
    peekZ: -3.5,
  },
  {
    // Slid against the courtyard's east wall; it used to stand 1.8 m clear of
    // every wall in the middle of the rain.
    id: 'w_courtyard',
    x: 23.26,
    z: -17.8,
    yaw: Math.PI / 2,
    facingX: -1,
    facingZ: 0,
    exitX: 22.06,
    exitZ: -17.8,
    peekX: 22.78,
    peekZ: -17.8,
    outdoor: true,
  },
];

function makeBox(
  id: string,
  cx: number,
  cz: number,
  sx: number,
  sz: number,
  blocksSight = false
): BoxCollider {
  return {
    id,
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
    blocksSight,
  };
}

export function buildWallColliders(): BoxCollider[] {
  const boxes: BoxCollider[] = [];
  for (const w of WALL_SPECS) {
    const sorted = [...w.openings].sort((a, b) => a.start - b.start);
    const halfT = w.thickness / 2;
    let cursor = w.from;

    const pushSeg = (a: number, b: number, blocksSight: boolean, tag: string) => {
      if (b - a < 0.02) return;
      if (w.axis === 'x') {
        boxes.push({
          id: `${w.id}_${tag}`,
          minX: a,
          maxX: b,
          minZ: w.fixed - halfT,
          maxZ: w.fixed + halfT,
          blocksSight,
        });
      } else {
        boxes.push({
          id: `${w.id}_${tag}`,
          minX: w.fixed - halfT,
          maxX: w.fixed + halfT,
          minZ: a,
          maxZ: b,
          blocksSight,
        });
      }
    };

    sorted.forEach((op, idx) => {
      pushSeg(cursor, op.start, true, `s${idx}`);
      if (op.kind === 'window') {
        pushSeg(op.start, op.end, true, `win${idx}`);
      } else if (op.kind === 'frontdoor') {
        pushSeg(op.start, op.end, true, `fd${idx}`);
      }
      cursor = op.end;
    });
    pushSeg(cursor, w.to, true, 'end');
  }
  return boxes;
}

export const PROP_COLLIDERS: BoxCollider[] = [
  // Grand Central Hallway
  makeBox('hall_console', -2.48, 3.6, 0.62, 1.95),
  makeBox('hall_clock', CLOCK_POS.x, CLOCK_POS.z, 0.56, 0.78),
  makeBox('hall_sidetable', 2.48, 3.8, 0.58, 1.0),

  // SW Parlor
  makeBox('parlor_gramo', GRAMOPHONE_POS.x, GRAMOPHONE_POS.z, 0.96, 0.96),
  makeBox('parlor_sofa', -13.6, 10.6, 1.0, 2.4),
  makeBox('parlor_coffee', -12.2, 10.6, 0.88, 1.4),
  makeBox('parlor_chair', -5.4, 11.8, 0.98, 0.98),
  makeBox('parlor_cabinet', -3.72, 3.8, 0.62, 1.5),

  // NW Mother's Room
  makeBox('bed_main', -12.6, -8.8, 2.7, 2.0),
  makeBox('bed_nightstand', -6.1, -9.8, 0.72, 0.72),
  makeBox('bed_rocker', -5.2, -3.4, 0.84, 0.96),
  makeBox('bed_vanity', -3.7, -3.2, 0.62, 1.5),

  // SE Kitchen (sits cleanly south of East Gallery doorway 6.4..8.8!)
  makeBox('kit_counter', 13.9, 11.2, 1.08, 3.6),
  makeBox('kit_prep', 12.6, 3.8, 1.65, 0.98),
  makeBox('kit_jar', 4.3, 3.6, 0.84, 0.84),
  makeBox('kit_table', 5.8, 11.6, 1.55, 1.0),

  // NE Cult Study
  makeBox('study_altar', 5.8, -9.8, 2.1, 0.9),
  makeBox('study_shelf_e', 14.1, -8.8, 0.68, 2.1, true),
  makeBox('study_shelf_w', 3.7, -3.2, 0.62, 1.9, true),

  // Spacious Courtyard
  makeBox('cy_well', WELL_POS.x, WELL_POS.z, 2.15, 2.15),
  makeBox('cy_grave_amena', -10.5, -20.8, 1.08, 1.95),
  makeBox('cy_grave_2', -13.4, -23.0, 0.92, 1.65),
  makeBox('cy_grave_3', -7.8, -24.2, 0.92, 1.65),
  makeBox('cy_barrel', 16.5, -16.8, 0.78, 0.78),

  // East Annex — north chamber
  makeBox('annex_n_table', 21.6, 9.4, 1.6, 0.8),
  makeBox('annex_n_chair', 22.9, 10.25, 0.9, 0.9),
  makeBox('annex_n_mirror', 19.2, 10.4, 0.5, 1.5, true),
  makeBox('annex_n_crib', 20.3, 3.4, 1.0, 1.6),

  // East Annex — store room
  makeBox('annex_s_shelf_n', 19.2, -8.9, 0.6, 2.2, true),
  makeBox('annex_s_shelf_s', 22.9, -3.4, 0.6, 2.2, true),
  makeBox('annex_s_crates', 19.4, -5.2, 1.2, 1.0),
  makeBox('annex_s_barrel', 22.6, -8.9, 0.8, 0.8),

  // Wardrobes
  ...WARDROBES.map((w) => {
    const alongX = Math.abs(w.facingZ) > 0.5;
    return makeBox(w.id, w.x, w.z, alongX ? 1.38 : 0.82, alongX ? 0.82 : 1.38, true);
  }),
];

export const WALL_COLLIDERS: BoxCollider[] = buildWallColliders();
export const ALL_COLLIDERS: BoxCollider[] = [...WALL_COLLIDERS, ...PROP_COLLIDERS];
export const SIGHT_BLOCKERS: BoxCollider[] = ALL_COLLIDERS.filter((c) => c.blocksSight);

// Full multi-hallway navigation graph — every edge verified clear of walls & props!
export const NAV_NODES: NavNode[] = [
  // 1. Grand Central Hallway
  { id: 'hall_s', x: 0, z: 11.4, neighbors: ['hall_ms'] },
  { id: 'hall_ms', x: 0, z: 7.6, neighbors: ['hall_s', 'hall_c', 'sw_d', 'se_d'] },
  { id: 'hall_c', x: 0, z: 0, neighbors: ['hall_ms', 'hall_mn', 'cw_d_hall', 'ce_d_hall'] },
  { id: 'hall_mn', x: 0, z: -6.3, neighbors: ['hall_c', 'hall_n', 'nw_d', 'ne_d'] },
  { id: 'hall_n', x: 0, z: -12.4, neighbors: ['hall_mn', 'cy_s', 'cl_w1', 'cl_e1'] },

  // 2. North Cloister Hallway (runs full 36m width across the back!)
  { id: 'cl_w2', x: -16.4, z: -12.4, neighbors: ['cl_w1', 'gw_n'] },
  { id: 'cl_w1', x: -8.9, z: -12.4, neighbors: ['cl_w2', 'hall_n', 'cl_nw_d', 'cl_cy_w'] },
  { id: 'cl_e1', x: 8.9, z: -12.4, neighbors: ['hall_n', 'cl_e2', 'cl_ne_d', 'cl_cy_e'] },
  { id: 'cl_e2', x: 16.4, z: -12.4, neighbors: ['cl_e1', 'ge_n', 'cl_annex'] },

  // 3. West Cross Hallway
  { id: 'cw_d_hall', x: -3.0, z: 0, neighbors: ['hall_c', 'cw_c'] },
  { id: 'cw_c', x: -8.9, z: 0, neighbors: ['cw_d_hall', 'cw_w', 'cw_n_d', 'cw_s_d'] },
  { id: 'cw_w', x: -16.4, z: 0, neighbors: ['cw_c', 'gw_n', 'gw_s'] },

  // 4. East Cross Hallway
  { id: 'ce_d_hall', x: 3.0, z: 0, neighbors: ['hall_c', 'ce_c'] },
  { id: 'ce_c', x: 8.9, z: 0, neighbors: ['ce_d_hall', 'ce_e', 'ce_n_d', 'ce_s_d'] },
  { id: 'ce_e', x: 16.4, z: 0, neighbors: ['ce_c', 'ge_n', 'ge_s'] },
  { id: 'ce_annex', x: 21.0, z: 0, neighbors: ['ce_e', 'annex_n_door', 'annex_s_door'] },

  // 5. West Gallery Flanking Hallway
  { id: 'gw_n', x: -16.4, z: -6.3, neighbors: ['cl_w2', 'cw_w', 'gw_nw_d'] },
  { id: 'gw_s', x: -16.4, z: 7.6, neighbors: ['cw_w', 'gw_sw_d', 'gw_end'] },
  { id: 'gw_end', x: -16.4, z: 12.2, neighbors: ['gw_s'] },

  // 6. East Gallery Flanking Hallway
  { id: 'ge_n', x: 16.4, z: -6.3, neighbors: ['cl_e2', 'ce_e', 'ge_ne_d', 'annex_sw_d'] },
  { id: 'ge_s', x: 16.4, z: 7.6, neighbors: ['ce_e', 'ge_se_d', 'ge_end', 'annex_nw_d'] },
  { id: 'ge_end', x: 16.4, z: 12.2, neighbors: ['ge_s'] },

  // East Annex — new wing (north chamber + south store room)
  { id: 'annex_n_door', x: 21.5, z: 1.8, neighbors: ['ce_annex', 'annex_n_hall'] },
  { id: 'annex_s_door', x: 21.5, z: -1.8, neighbors: ['ce_annex', 'annex_s_hall'] },
  { id: 'annex_nw_d', x: 18.0, z: 7.6, neighbors: ['ge_s', 'annex_n_hall'] },
  { id: 'annex_n_hall', x: 21.0, z: 7.6, neighbors: ['annex_n_door', 'annex_nw_d', 'annex_n_end'] },
  { id: 'annex_n_end', x: 23.4, z: 7.6, neighbors: ['annex_n_hall'] },
  { id: 'annex_sw_d', x: 18.0, z: -6.3, neighbors: ['ge_n', 'annex_s_hall'] },
  { id: 'annex_s_hall', x: 21.0, z: -6.3, neighbors: ['annex_s_door', 'annex_sw_d', 'annex_s_e'] },
  { id: 'annex_s_e', x: 23.4, z: -6.3, neighbors: ['annex_s_hall'] },
  { id: 'annex_s_cloister_d', x: 21.5, z: -10.8, neighbors: ['cl_annex', 'annex_s_hall'] },
  { id: 'cl_annex', x: 21.0, z: -12.4, neighbors: ['cl_e2', 'annex_s_cloister_d'] },

  // Doorway bridges
  { id: 'sw_d', x: -3.0, z: 7.6, neighbors: ['hall_ms', 'sw_c'] },
  { id: 'nw_d', x: -3.0, z: -6.3, neighbors: ['hall_mn', 'nw_c'] },
  { id: 'se_d', x: 3.0, z: 7.6, neighbors: ['hall_ms', 'se_c'] },
  { id: 'ne_d', x: 3.0, z: -6.3, neighbors: ['hall_mn', 'ne_c'] },
  { id: 'gw_nw_d', x: -14.8, z: -6.3, neighbors: ['gw_n', 'nw_w'] },
  { id: 'gw_sw_d', x: -14.8, z: 7.6, neighbors: ['gw_s', 'sw_w'] },
  { id: 'ge_ne_d', x: 14.8, z: -6.3, neighbors: ['ge_n', 'ne_e'] },
  { id: 'ge_se_d', x: 14.8, z: 7.6, neighbors: ['ge_s', 'se_e'] },
  { id: 'cl_nw_d', x: -8.9, z: -10.8, neighbors: ['cl_w1', 'nw_c'] },
  { id: 'cl_ne_d', x: 8.9, z: -10.8, neighbors: ['cl_e1', 'ne_c'] },
  { id: 'cl_cy_w', x: -8.9, z: -14.0, neighbors: ['cl_w1', 'cy_sw'] },
  { id: 'cl_cy_e', x: 8.9, z: -14.0, neighbors: ['cl_e1', 'cy_se'] },
  { id: 'cw_n_d', x: -8.9, z: -1.8, neighbors: ['cw_c', 'nw_c'] },
  { id: 'cw_s_d', x: -8.9, z: 1.8, neighbors: ['cw_c', 'sw_c'] },
  { id: 'ce_n_d', x: 8.9, z: -1.8, neighbors: ['ce_c', 'ne_c'] },
  { id: 'ce_s_d', x: 8.9, z: 1.8, neighbors: ['ce_c', 'se_c'] },

  // Wing Room Interiors
  { id: 'sw_c', x: -8.9, z: 7.6, neighbors: ['sw_d', 'cw_s_d', 'sw_w', 'sw_s'] },
  { id: 'sw_w', x: -12.6, z: 7.6, neighbors: ['sw_c', 'gw_sw_d'] },
  { id: 'sw_s', x: -8.9, z: 11.4, neighbors: ['sw_c'] },

  { id: 'nw_c', x: -8.9, z: -6.3, neighbors: ['nw_d', 'cl_nw_d', 'cw_n_d', 'nw_w'] },
  { id: 'nw_w', x: -12.8, z: -6.3, neighbors: ['nw_c', 'gw_nw_d'] },

  { id: 'se_c', x: 8.9, z: 7.6, neighbors: ['se_d', 'ce_s_d', 'se_e', 'se_s'] },
  { id: 'se_e', x: 12.2, z: 7.6, neighbors: ['se_c', 'ge_se_d'] },
  { id: 'se_s', x: 8.9, z: 11.4, neighbors: ['se_c'] },

  { id: 'ne_c', x: 8.9, z: -6.3, neighbors: ['ne_d', 'cl_ne_d', 'ce_n_d', 'ne_e'] },
  { id: 'ne_e', x: 12.6, z: -6.3, neighbors: ['ne_c', 'ge_ne_d'] },

  // Courtyard (wide loop around the Cursed Well)
  { id: 'cy_s', x: 0, z: -16.6, neighbors: ['hall_n', 'cy_w', 'cy_e', 'cy_sw', 'cy_se'] },
  { id: 'cy_w', x: -4.2, z: -21.2, neighbors: ['cy_s', 'cy_n', 'cy_sw'] },
  { id: 'cy_n', x: 0, z: -25.4, neighbors: ['cy_w', 'cy_e'] },
  { id: 'cy_e', x: 4.2, z: -21.2, neighbors: ['cy_s', 'cy_n', 'cy_se', 'cy_ne'] },
  { id: 'cy_sw', x: -8.9, z: -16.6, neighbors: ['cy_s', 'cy_w', 'cl_cy_w'] },
  { id: 'cy_se', x: 8.9, z: -16.6, neighbors: ['cy_s', 'cy_e', 'cl_cy_e', 'cy_ne'] },
  { id: 'cy_ne', x: 13.0, z: -21.6, neighbors: ['cy_se', 'cy_e', 'cy_e2'] },
  { id: 'cy_e2', x: 21.0, z: -21.2, neighbors: ['cy_ne', 'cy_n'] },
];

export const NAV_MAP = new Map<string, NavNode>(NAV_NODES.map((n) => [n.id, n]));

export const PATROL_NODE_IDS = [
  'hall_c',
  'hall_ms',
  'hall_mn',
  'cl_w1',
  'cl_e1',
  'cw_c',
  'ce_c',
  'ce_annex',
  'annex_n_hall',
  'annex_s_hall',
  'cl_annex',
  'gw_n',
  'gw_s',
  'ge_n',
  'ge_s',
  'sw_c',
  'nw_c',
  'se_c',
  'ne_c',
  'cy_s',
  'cy_e',
  'cy_e2',
  'cy_sw',
];

export function getRoomAt(x: number, z: number): RoomDef {
  for (const r of ROOMS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      return r;
    }
  }
  return ROOMS[0];
}

export function segmentIntersectsBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: BoxCollider
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < box.minX || ax > box.maxX) return false;
  } else {
    let t1 = (box.minX - ax) / dx;
    let t2 = (box.maxX - ax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < box.minZ || az > box.maxZ) return false;
  } else {
    let t1 = (box.minZ - az) / dz;
    let t2 = (box.maxZ - az) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return true;
}

export function hasLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  for (let i = 0; i < SIGHT_BLOCKERS.length; i++) {
    if (segmentIntersectsBox(ax, az, bx, bz, SIGHT_BLOCKERS[i])) {
      return false;
    }
  }
  return true;
}

export function hasClearWalkLine(ax: number, az: number, bx: number, bz: number): boolean {
  for (let i = 0; i < ALL_COLLIDERS.length; i++) {
    const c = ALL_COLLIDERS[i];
    if (
      segmentIntersectsBox(ax, az, bx, bz, {
        id: c.id,
        minX: c.minX - 0.25,
        maxX: c.maxX + 0.25,
        minZ: c.minZ - 0.25,
        maxZ: c.maxZ + 0.25,
        blocksSight: c.blocksSight,
      })
    ) {
      return false;
    }
  }
  return true;
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: BoxCollider[] = ALL_COLLIDERS
): { x: number; z: number } {
  let rx = x;
  let rz = z;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const left = Math.abs(rx - b.minX);
          const right = Math.abs(b.maxX - rx);
          const top = Math.abs(rz - b.minZ);
          const bottom = Math.abs(b.maxZ - rz);
          const m = Math.min(left, right, top, bottom);
          if (m === left) rx = b.minX - radius;
          else if (m === right) rx = b.maxX + radius;
          else if (m === top) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }
  }
  rx = Math.max(MAP_BOUNDS.minX + radius + 0.1, Math.min(MAP_BOUNDS.maxX - radius - 0.1, rx));
  rz = Math.max(MAP_BOUNDS.minZ + radius + 0.1, Math.min(MAP_BOUNDS.maxZ - radius - 0.1, rz));
  return { x: rx, z: rz };
}

export function findNearestNavNode(x: number, z: number, preferLos = true): NavNode {
  let best = NAV_NODES[0];
  let bestScore = Infinity;
  for (const n of NAV_NODES) {
    const d = Math.hypot(n.x - x, n.z - z);
    const penalty = preferLos && !hasLineOfSight(x, z, n.x, n.z) ? 14 : 0;
    const score = d + penalty;
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

export function findNavPath(startId: string, goalId: string): NavNode[] {
  if (startId === goalId) {
    const node = NAV_MAP.get(goalId);
    return node ? [node] : [];
  }
  const goal = NAV_MAP.get(goalId);
  if (!goal || !NAV_MAP.has(startId)) return [];

  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([
    [startId, Math.hypot(NAV_MAP.get(startId)!.x - goal.x, NAV_MAP.get(startId)!.z - goal.z)],
  ]);

  while (open.size > 0) {
    let current = '';
    let bestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = id;
      }
    }
    if (current === goalId) {
      const path: NavNode[] = [];
      let cur: string | undefined = current;
      while (cur) {
        const node = NAV_MAP.get(cur);
        if (node) path.unshift(node);
        cur = cameFrom.get(cur);
      }
      return path;
    }
    open.delete(current);
    const curNode = NAV_MAP.get(current)!;
    const curG = gScore.get(current) ?? Infinity;

    for (const nbId of curNode.neighbors) {
      const nb = NAV_MAP.get(nbId);
      if (!nb) continue;
      const tentative = curG + Math.hypot(nb.x - curNode.x, nb.z - curNode.z);
      if (tentative < (gScore.get(nbId) ?? Infinity)) {
        cameFrom.set(nbId, current);
        gScore.set(nbId, tentative);
        fScore.set(nbId, tentative + Math.hypot(nb.x - goal.x, nb.z - goal.z));
        open.add(nbId);
      }
    }
  }
  return [];
}

export interface MinimapSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  kind: 'wall' | 'window' | 'courtyard';
}

export const MINIMAP_SEGMENTS: MinimapSegment[] = (() => {
  const segs: MinimapSegment[] = [];
  for (const w of WALL_SPECS) {
    const sorted = [...w.openings].sort((a, b) => a.start - b.start);
    let cursor = w.from;
    const push = (a: number, b: number, kind: MinimapSegment['kind']) => {
      if (b - a < 0.05) return;
      if (w.axis === 'x') {
        segs.push({ x1: a, z1: w.fixed, x2: b, z2: w.fixed, kind });
      } else {
        segs.push({ x1: w.fixed, z1: a, x2: w.fixed, z2: b, kind });
      }
    };
    const baseKind = w.material === 'courtyard' ? 'courtyard' : 'wall';
    for (const op of sorted) {
      push(cursor, op.start, baseKind);
      if (op.kind === 'window') {
        push(op.start, op.end, 'window');
      }
      cursor = op.end;
    }
    push(cursor, w.to, baseKind);
  }
  return segs;
})();
