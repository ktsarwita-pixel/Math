import * as THREE from 'three';
import {
  EYE_X,
  EYE_Y,
  MOUTH_HALF_W,
  MOUTH_LINE_Y,
  canvasScaleAt,
  headToCanvas,
  mouthSlitY,
} from './faceSpec';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(
  w: number,
  h: number,
  drawScale = 1
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  if (drawScale !== 1) ctx.scale(drawScale, drawScale);
  return [c, ctx];
}

export interface TexturePack {
  wallFull: THREE.CanvasTexture;
  wallUpper: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  tegelFloor: THREE.CanvasTexture;
  tegelBump: THREE.CanvasTexture;
  woodFloor: THREE.CanvasTexture;
  woodDark: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  ceiling: THREE.CanvasTexture;
  courtyardGround: THREE.CanvasTexture;
  mossyBrick: THREE.CanvasTexture;
  mossyBrickBump: THREE.CanvasTexture;
  wardrobeDoor: THREE.CanvasTexture;
  frontDoor: THREE.CanvasTexture;
  windowGlass: THREE.CanvasTexture;
  batikRug: THREE.CanvasTexture;
  occultSigil: THREE.CanvasTexture;
  portraitNormal: THREE.CanvasTexture;
  portraitCursed: THREE.CanvasTexture;
  cultPhoto: THREE.CanvasTexture;
  graveAmena: THREE.CanvasTexture;
  amenaFace: THREE.CanvasTexture;
  amenaEye: THREE.CanvasTexture;
  amenaShroud: THREE.CanvasTexture;
  amenaVeil: THREE.CanvasTexture;
  mosquitoNet: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  cloneRepeat: (tex: THREE.CanvasTexture, rx: number, ry: number) => THREE.CanvasTexture;
  dispose: () => void;
}

export function createTexturePack(): TexturePack {
  const all: THREE.Texture[] = [];
  const register = (
    canvas: HTMLCanvasElement,
    opts: { srgb?: boolean; repeat?: boolean; rx?: number; ry?: number } = {}
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (opts.repeat !== false) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(opts.rx ?? 1, opts.ry ?? 1);
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.anisotropy = 2;
    tex.needsUpdate = true;
    all.push(tex);
    return tex;
  };

  const cloneRepeat = (src: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture => {
    const t = src.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.colorSpace = src.colorSpace;
    t.needsUpdate = true;
    all.push(t);
    return t;
  };

  // 1. Colonial damp plaster wall with lower teak wainscoting (512x512)
  const buildPlaster = (withWainscot: boolean, seed: number): HTMLCanvasElement => {
    const [c, ctx] = makeCanvas(256, 256, 0.5);
    const rnd = mulberry32(seed);
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#595346');
    grad.addColorStop(0.12, '#7d7563');
    grad.addColorStop(0.55, '#8a806c');
    grad.addColorStop(0.85, '#68604f');
    grad.addColorStop(1, '#4c4538');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle vintage faded vertical wallpaper stripe
    ctx.fillStyle = 'rgba(42, 38, 28, 0.08)';
    for (let x = 0; x < 512; x += 32) {
      ctx.fillRect(x, 0, 10, 512);
    }

    // Damp mildew & water blotches
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = 12 + rnd() * 58;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const dark = rnd() > 0.25;
      g.addColorStop(
        0,
        dark
          ? `rgba(34, 36, 26, ${0.08 + rnd() * 0.16})`
          : `rgba(170, 158, 132, ${0.05 + rnd() * 0.09})`
      );
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vertical damp drip streaks from ceiling
    for (let i = 0; i < 36; i++) {
      const x = rnd() * 512;
      const len = 40 + rnd() * 190;
      const g = ctx.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(28, 26, 20, ${0.18 + rnd() * 0.2})`);
      g.addColorStop(1, 'rgba(28, 26, 20, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 2 + rnd() * 9, len);
    }

    // Hairline plaster cracks
    ctx.strokeStyle = 'rgba(25, 22, 18, 0.38)';
    for (let i = 0; i < 10; i++) {
      let x = rnd() * 512;
      let y = rnd() * 360;
      ctx.lineWidth = 0.8 + rnd() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (rnd() - 0.5) * 34;
        y += 8 + rnd() * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Fine plaster grit
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(20,18,14,0.12)' : 'rgba(220,210,185,0.08)';
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }

    if (withWainscot) {
      // Top dark cornice molding
      ctx.fillStyle = '#2b1e15';
      ctx.fillRect(0, 0, 512, 18);
      ctx.fillStyle = '#433022';
      ctx.fillRect(0, 18, 512, 5);

      // Lower dark Javanese teak wainscoting (bottom ~30% = y 356..512)
      const wy = 356;
      const wg = ctx.createLinearGradient(0, wy, 0, 512);
      wg.addColorStop(0, '#3a271a');
      wg.addColorStop(0.5, '#2f1f14');
      wg.addColorStop(1, '#1d120b');
      ctx.fillStyle = wg;
      ctx.fillRect(0, wy, 512, 512 - wy);

      // Vertical grooved teak planks
      for (let x = 0; x < 512; x += 32) {
        ctx.fillStyle = `rgba(0,0,0,${0.28 + rnd() * 0.14})`;
        ctx.fillRect(x, wy + 12, 2, 512 - wy);
        ctx.fillStyle = 'rgba(120, 84, 54, 0.12)';
        ctx.fillRect(x + 3, wy + 12, 3, 512 - wy);
      }
      // Chair rail
      ctx.fillStyle = '#4d3523';
      ctx.fillRect(0, wy - 6, 512, 14);
      ctx.fillStyle = '#1b110a';
      ctx.fillRect(0, wy + 8, 512, 4);
      // Baseboard
      ctx.fillStyle = '#180f09';
      ctx.fillRect(0, 492, 512, 20);
    }
    return c;
  };

  const wallFull = register(buildPlaster(true, 101));
  const wallUpper = register(buildPlaster(false, 202));

  // Wall bump
  const [wbC, wb] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(303);
    wb.fillStyle = '#808080';
    wb.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const v = 95 + Math.floor(rnd() * 65);
      wb.fillStyle = `rgb(${v},${v},${v})`;
      wb.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 4, 2 + rnd() * 4);
    }
    for (let i = 0; i < 20; i++) {
      wb.fillStyle = 'rgba(40,40,40,0.35)';
      wb.beginPath();
      wb.arc(rnd() * 256, rnd() * 256, 6 + rnd() * 18, 0, Math.PI * 2);
      wb.fill();
    }
  }
  const wallBump = register(wbC, { srgb: false });

  // 2. Vintage Indonesian/Dutch-Indies Tegel Checkerboard Floor (512x512, 4x4 tiles)
  const [tfC, tf] = makeCanvas(256, 256, 0.5);
  const [tbC, tb] = makeCanvas(256, 256, 0.5);
  {
    const rnd = mulberry32(404);
    const n = 4;
    const s = 512 / n;
    tb.fillStyle = '#c8c8c8';
    tb.fillRect(0, 0, 512, 512);
    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        const light = (ix + iy) % 2 === 0;
        const jitter = Math.floor((rnd() - 0.5) * 14);
        if (light) {
          tf.fillStyle = `rgb(${156 + jitter}, ${146 + jitter}, ${126 + jitter})`;
        } else {
          tf.fillStyle = `rgb(${54 + jitter}, ${58 + jitter}, ${56 + jitter})`;
        }
        tf.fillRect(ix * s, iy * s, s, s);

        // Subtle inner vintage tegel border & corner wear
        tf.strokeStyle = light ? 'rgba(70,62,48,0.16)' : 'rgba(130,126,110,0.1)';
        tf.lineWidth = 2;
        tf.strokeRect(ix * s + 10, iy * s + 10, s - 20, s - 20);

        // Grime smudge
        for (let k = 0; k < 5; k++) {
          const gx = ix * s + rnd() * s;
          const gy = iy * s + rnd() * s;
          const gr = 12 + rnd() * 34;
          const g = tf.createRadialGradient(gx, gy, 1, gx, gy, gr);
          g.addColorStop(0, `rgba(28,24,18,${0.08 + rnd() * 0.14})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          tf.fillStyle = g;
          tf.fillRect(ix * s, iy * s, s, s);
        }

        // Grout lines
        tf.strokeStyle = '#201d18';
        tf.lineWidth = 4;
        tf.strokeRect(ix * s, iy * s, s, s);
        tb.strokeStyle = '#252525';
        tb.lineWidth = 5;
        tb.strokeRect(ix * s, iy * s, s, s);
      }
    }
  }
  const tegelFloor = register(tfC);
  const tegelBump = register(tbC, { srgb: false });

  // 3. Aged Teak Wood (floor & dark furniture)
  const buildWood = (base: [number, number, number], seed: number, planks: number) => {
    const [c, ctx] = makeCanvas(256, 256, 0.5);
    const rnd = mulberry32(seed);
    const ph = 512 / planks;
    for (let p = 0; p < planks; p++) {
      const j = Math.floor((rnd() - 0.5) * 16);
      ctx.fillStyle = `rgb(${Math.max(12, base[0] + j)}, ${Math.max(8, base[1] + j)}, ${Math.max(6, base[2] + j)})`;
      ctx.fillRect(0, p * ph, 512, ph);

      // Grain streaks
      for (let g = 0; g < 26; g++) {
        const y = p * ph + rnd() * ph;
        ctx.strokeStyle =
          rnd() > 0.4
            ? `rgba(12, 7, 3, ${0.12 + rnd() * 0.18})`
            : `rgba(145, 102, 65, ${0.06 + rnd() * 0.08})`;
        ctx.lineWidth = 1 + rnd() * 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(170, y + (rnd() - 0.5) * 8, 340, y + (rnd() - 0.5) * 8, 512, y);
        ctx.stroke();
      }
      // Seam
      ctx.fillStyle = 'rgba(8, 5, 2, 0.72)';
      ctx.fillRect(0, p * ph, 512, 3);
      // Butt joint
      const jx = ((p * 197 + Math.floor(rnd() * 80)) % 460) + 24;
      ctx.fillRect(jx, p * ph, 2, ph);
    }
    return c;
  };
  const woodFloor = register(buildWood([74, 49, 32], 505, 8));
  const woodDark = register(buildWood([54, 35, 22], 606, 6));

  const [wdbC, wdb] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(607);
    wdb.fillStyle = '#909090';
    wdb.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const y = rnd() * 256;
      const v = 60 + Math.floor(rnd() * 70);
      wdb.fillStyle = `rgb(${v},${v},${v})`;
      wdb.fillRect(0, y, 256, 1.5);
    }
    for (let p = 0; p < 8; p++) {
      wdb.fillStyle = '#202020';
      wdb.fillRect(0, p * 32, 256, 2);
    }
  }
  const woodBump = register(wdbC, { srgb: false });

  // 4. Kitchen worn olive-grey ceramic tile
  const [ktC, kt] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(707);
    const s = 64;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const j = Math.floor((rnd() - 0.5) * 14);
        kt.fillStyle = `rgb(${94 + j}, ${100 + j}, ${88 + j})`;
        kt.fillRect(x * s, y * s, s, s);
        kt.fillStyle = `rgba(30, 26, 18, ${0.08 + rnd() * 0.14})`;
        kt.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
        kt.strokeStyle = '#23241e';
        kt.lineWidth = 3;
        kt.strokeRect(x * s, y * s, s, s);
      }
    }
  }
  const kitchenTile = register(ktC);

  // 5. Ceiling stained timber/plaster
  const [clC, cl] = makeCanvas(256, 256, 0.5);
  {
    const rnd = mulberry32(808);
    cl.fillStyle = '#474138';
    cl.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      cl.fillStyle = 'rgba(18, 13, 9, 0.45)';
      cl.fillRect(0, y, 512, 3);
    }
    for (let i = 0; i < 40; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = 20 + rnd() * 65;
      const g = cl.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, 'rgba(22, 18, 12, 0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      cl.fillStyle = g;
      cl.beginPath();
      cl.arc(x, y, r, 0, Math.PI * 2);
      cl.fill();
    }
  }
  const ceiling = register(clC);

  // 6. Courtyard wet mossy earth & flagstones
  const [cgC, cg] = makeCanvas(256, 256, 0.5);
  {
    const rnd = mulberry32(909);
    cg.fillStyle = '#242921';
    cg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 140; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = 10 + rnd() * 44;
      cg.fillStyle =
        rnd() > 0.45
          ? `rgba(42, 54, 34, ${0.2 + rnd() * 0.25})`
          : `rgba(24, 20, 16, ${0.25 + rnd() * 0.3})`;
      cg.beginPath();
      cg.arc(x, y, r, 0, Math.PI * 2);
      cg.fill();
    }
    // Worn damp flagstones
    for (let i = 0; i < 28; i++) {
      const x = rnd() * 460;
      const y = rnd() * 460;
      const w = 42 + rnd() * 55;
      const h = 34 + rnd() * 46;
      const v = 54 + Math.floor(rnd() * 24);
      cg.fillStyle = `rgba(${v}, ${v + 4}, ${v + 2}, 0.58)`;
      cg.beginPath();
      cg.roundRect(x, y, w, h, 10);
      cg.fill();
      cg.strokeStyle = 'rgba(12, 16, 10, 0.65)';
      cg.lineWidth = 3;
      cg.stroke();
    }
  }
  const courtyardGround = register(cgC);

  // 7. Mossy Dutch brick (courtyard wall & cursed well)
  const [mbC, mb] = makeCanvas(256, 256);
  const [mbbC, mbb] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(1010);
    mb.fillStyle = '#262922';
    mb.fillRect(0, 0, 256, 256);
    mbb.fillStyle = '#252525';
    mbb.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        const j = Math.floor((rnd() - 0.5) * 18);
        mb.fillStyle = `rgb(${78 + j}, ${66 + j}, ${58 + j})`;
        mb.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
        const bv = 140 + Math.floor(rnd() * 60);
        mbb.fillStyle = `rgb(${bv},${bv},${bv})`;
        mbb.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    // Creeping dark green moss
    for (let i = 0; i < 65; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const rad = 6 + rnd() * 26;
      mb.fillStyle = `rgba(34, 52, 28, ${0.22 + rnd() * 0.3})`;
      mb.beginPath();
      mb.arc(x, y, rad, 0, Math.PI * 2);
      mb.fill();
    }
  }
  const mossyBrick = register(mbC);
  const mossyBrickBump = register(mbbC, { srgb: false });

  // 8. Louvered Wardrobe Door (256x512)
  const [wdC, wd] = makeCanvas(128, 256, 0.5);
  {
    wd.fillStyle = '#382417';
    wd.fillRect(0, 0, 256, 512);
    // Double door frame
    for (const dx of [0, 128]) {
      wd.strokeStyle = '#1b1009';
      wd.lineWidth = 6;
      wd.strokeRect(dx + 4, 6, 120, 500);
      // Upper louvered vents (clearly signals "you can peek/hide here!")
      wd.fillStyle = '#140b06';
      wd.fillRect(dx + 22, 42, 84, 240);
      for (let y = 46; y < 278; y += 12) {
        wd.fillStyle = '#4e3320';
        wd.fillRect(dx + 24, y, 80, 6);
        wd.fillStyle = '#070402';
        wd.fillRect(dx + 24, y + 6, 80, 6);
      }
      // Lower carved panel
      wd.fillStyle = '#2c1b10';
      wd.fillRect(dx + 22, 316, 84, 150);
      wd.strokeStyle = '#5a3c26';
      wd.lineWidth = 3;
      wd.strokeRect(dx + 28, 322, 72, 138);
    }
    // Brass handles
    wd.fillStyle = '#b9934c';
    wd.fillRect(108, 250, 9, 34);
    wd.fillRect(139, 250, 9, 34);
    // Center seam
    wd.fillStyle = '#080503';
    wd.fillRect(126, 0, 4, 512);
  }
  const wardrobeDoor = register(wdC, { repeat: false });

  // 9. Carved Colonial Front Door (512x512)
  const [fdC, fd] = makeCanvas(256, 256, 0.5);
  {
    fd.fillStyle = '#2e1d12';
    fd.fillRect(0, 0, 512, 512);
    for (const dx of [0, 256]) {
      fd.strokeStyle = '#140b06';
      fd.lineWidth = 10;
      fd.strokeRect(dx + 6, 6, 244, 500);
      for (const py of [36, 200, 355]) {
        fd.fillStyle = '#22140c';
        fd.fillRect(dx + 34, py, 188, 125);
        fd.strokeStyle = '#5a3b24';
        fd.lineWidth = 4;
        fd.strokeRect(dx + 42, py + 8, 172, 109);
      }
    }
    // Brass ring knockers
    fd.strokeStyle = '#c49a45';
    fd.lineWidth = 6;
    fd.beginPath();
    fd.arc(218, 258, 16, 0, Math.PI * 2);
    fd.stroke();
    fd.beginPath();
    fd.arc(294, 258, 16, 0, Math.PI * 2);
    fd.stroke();
    // Center crack leaking faint pale moonlight
    fd.fillStyle = '#0a0e14';
    fd.fillRect(253, 0, 6, 512);
  }
  const frontDoor = register(fdC, { repeat: false });

  // 10. Rain-streaked window glass (256x256)
  const [wgC, wg] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(1111);
    const g = wg.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(65, 98, 130, 0.34)');
    g.addColorStop(0.6, 'rgba(42, 68, 94, 0.24)');
    g.addColorStop(1, 'rgba(22, 36, 50, 0.38)');
    wg.fillStyle = g;
    wg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 120; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const len = 14 + rnd() * 48;
      wg.strokeStyle = `rgba(185, 215, 242, ${0.14 + rnd() * 0.28})`;
      wg.lineWidth = 1 + rnd() * 1.2;
      wg.beginPath();
      wg.moveTo(x, y);
      wg.lineTo(x - len * 0.08, y + len);
      wg.stroke();
    }
  }
  const windowGlass = register(wgC, { repeat: false });

  // 11. Batik woven rug / altar cloth (256x256)
  const [brC, br] = makeCanvas(256, 256);
  {
    br.fillStyle = '#4a1b18';
    br.fillRect(0, 0, 256, 256);
    br.strokeStyle = '#9c783c';
    br.lineWidth = 8;
    br.strokeRect(12, 12, 232, 232);
    br.strokeStyle = '#241210';
    br.lineWidth = 4;
    br.strokeRect(24, 24, 208, 208);
    // Diagonal parang-inspired batik motif
    br.strokeStyle = 'rgba(182, 144, 78, 0.38)';
    br.lineWidth = 3;
    for (let i = -256; i < 512; i += 28) {
      br.beginPath();
      br.moveTo(i, 30);
      br.lineTo(i + 196, 226);
      br.stroke();
    }
    // Center diamond medallion
    br.fillStyle = '#281414';
    br.beginPath();
    br.moveTo(128, 56);
    br.lineTo(188, 128);
    br.lineTo(128, 200);
    br.lineTo(68, 128);
    br.closePath();
    br.fill();
    br.strokeStyle = '#b48b48';
    br.lineWidth = 3;
    br.stroke();
  }
  const batikRug = register(brC, { repeat: false });

  // 12. Occult Floor Sigil (512x512, transparent)
  const [osC, os] = makeCanvas(256, 256, 0.5);
  {
    os.clearRect(0, 0, 512, 512);
    const cx = 256;
    const cy = 256;
    os.strokeStyle = 'rgba(155, 34, 26, 0.82)';
    os.lineWidth = 6;
    for (const r of [232, 204, 130, 58]) {
      os.beginPath();
      os.arc(cx, cy, r, 0, Math.PI * 2);
      os.stroke();
    }
    // 8-pointed ritual star
    os.strokeStyle = 'rgba(205, 175, 140, 0.55)';
    os.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a1 = (i / 8) * Math.PI * 2;
      const a2 = ((i + 3) / 8) * Math.PI * 2;
      os.beginPath();
      os.moveTo(cx + Math.cos(a1) * 202, cy + Math.sin(a1) * 202);
      os.lineTo(cx + Math.cos(a2) * 202, cy + Math.sin(a2) * 202);
      os.stroke();
    }
    // Glyph ticks around ring
    os.fillStyle = 'rgba(185, 44, 34, 0.85)';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      os.save();
      os.translate(cx + Math.cos(a) * 218, cy + Math.sin(a) * 218);
      os.rotate(a + Math.PI / 2);
      os.fillRect(-2, -8, 4, 16);
      if (i % 2 === 0) os.fillRect(-7, -2, 14, 3);
      os.restore();
    }
    // Center all-seeing eye
    os.strokeStyle = 'rgba(190, 42, 32, 0.9)';
    os.lineWidth = 5;
    os.beginPath();
    os.moveTo(cx - 42, cy);
    os.quadraticCurveTo(cx, cy - 30, cx + 42, cy);
    os.quadraticCurveTo(cx, cy + 30, cx - 42, cy);
    os.stroke();
    os.beginPath();
    os.arc(cx, cy, 12, 0, Math.PI * 2);
    os.fill();
  }
  const occultSigil = register(osC, { repeat: false });

  // 13. Haunted Portrait of AMENA (normal & cursed)
  const buildPortrait = (cursed: boolean): HTMLCanvasElement => {
    const [c, ctx] = makeCanvas(256, 340);
    const rnd = mulberry32(cursed ? 1313 : 1212);
    const bg = ctx.createRadialGradient(128, 130, 20, 128, 170, 190);
    bg.addColorStop(0, cursed ? '#3d2a24' : '#5e513e');
    bg.addColorStop(1, '#120d0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 340);

    // White lace veil / shroud draped over head & shoulders
    ctx.fillStyle = cursed ? '#9d9586' : '#c6baa2';
    ctx.beginPath();
    ctx.moveTo(28, 340);
    ctx.quadraticCurveTo(46, 175, 80, 92);
    ctx.quadraticCurveTo(128, 36, 176, 92);
    ctx.quadraticCurveTo(210, 175, 228, 340);
    ctx.closePath();
    ctx.fill();

    // Long dark hair framing face
    ctx.fillStyle = '#0f0c0b';
    ctx.beginPath();
    ctx.ellipse(128, 148, 52, 74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(76, 145, 104, 150);

    // Neck & pale oval face
    ctx.fillStyle = cursed ? '#b7bab2' : '#d5c6ac';
    ctx.fillRect(112, 188, 32, 46);
    ctx.beginPath();
    ctx.ellipse(128, 142, 36, 50, cursed ? 0.08 : 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair parting
    ctx.fillStyle = '#0c0908';
    ctx.beginPath();
    ctx.moveTo(128, 90);
    ctx.quadraticCurveTo(92, 102, 90, 168);
    ctx.lineTo(80, 150);
    ctx.quadraticCurveTo(84, 86, 128, 84);
    ctx.quadraticCurveTo(172, 86, 176, 150);
    ctx.lineTo(166, 168);
    ctx.quadraticCurveTo(164, 102, 128, 90);
    ctx.fill();

    // Hollowed cheeks
    ctx.fillStyle = cursed ? 'rgba(30,22,26,0.45)' : 'rgba(65,50,38,0.22)';
    ctx.beginPath();
    ctx.ellipse(104, 156, 9, 15, 0.2, 0, Math.PI * 2);
    ctx.ellipse(152, 156, 9, 15, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    if (!cursed) {
      ctx.fillStyle = 'rgba(40, 28, 20, 0.55)';
      ctx.beginPath();
      ctx.ellipse(113, 136, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.ellipse(143, 136, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#120d0a';
      ctx.beginPath();
      ctx.arc(113, 136, 3.6, 0, Math.PI * 2);
      ctx.arc(143, 136, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ece2cf';
      ctx.fillRect(112, 134, 1.5, 1.5);
      ctx.fillRect(142, 134, 1.5, 1.5);
    } else {
      ctx.fillStyle = '#080405';
      ctx.beginPath();
      ctx.ellipse(113, 136, 11, 9, 0.1, 0, Math.PI * 2);
      ctx.ellipse(143, 138, 11, 9, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Weeping dark blood streaks
      ctx.fillStyle = 'rgba(85, 10, 10, 0.85)';
      ctx.fillRect(111, 142, 3.5, 44);
      ctx.fillRect(141, 144, 3.5, 52);
      // Tiny piercing milky dots
      ctx.fillStyle = '#f2f0e4';
      ctx.fillRect(112, 135, 2.2, 2.2);
      ctx.fillRect(142, 137, 2.2, 2.2);
    }

    // Nose
    ctx.strokeStyle = 'rgba(42, 30, 22, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 134);
    ctx.lineTo(125, 156);
    ctx.lineTo(131, 157);
    ctx.stroke();

    // Mouth
    if (!cursed) {
      ctx.strokeStyle = '#3b2420';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(116, 170);
      ctx.quadraticCurveTo(128, 168, 140, 170);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0b0304';
      ctx.beginPath();
      ctx.ellipse(128, 174, 15, 12, 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Kebaya collar & subtle brass bell emblem
    ctx.fillStyle = cursed ? '#7c7468' : '#b2a58c';
    ctx.beginPath();
    ctx.moveTo(70, 340);
    ctx.lineTo(104, 224);
    ctx.lineTo(152, 224);
    ctx.lineTo(186, 340);
    ctx.closePath();
    ctx.fill();

    // Aged vignette & sepia dust scratches
    const vg = ctx.createRadialGradient(128, 160, 60, 128, 170, 200);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,6,4,0.82)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, 256, 340);

    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = `rgba(220,200,170,${rnd() * 0.12})`;
      ctx.fillRect(rnd() * 256, rnd() * 340, 1.5, 1.5);
    }

    ctx.fillStyle = cursed ? 'rgba(175, 42, 34, 0.85)' : 'rgba(205, 186, 152, 0.72)';
    ctx.font = '600 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('AMENA', 128, 318);
    return c;
  };
  const portraitNormal = register(buildPortrait(false), { repeat: false });
  const portraitCursed = register(buildPortrait(true), { repeat: false });

  // 14. Vintage Cult Sect Group Photo (256x192)
  const [cpC, cp] = makeCanvas(256, 192);
  {
    const g = cp.createLinearGradient(0, 0, 0, 192);
    g.addColorStop(0, '#4f463a');
    g.addColorStop(1, '#1b1611');
    cp.fillStyle = g;
    cp.fillRect(0, 0, 256, 192);
    // Old house silhouette
    cp.fillStyle = '#251f19';
    cp.fillRect(36, 48, 184, 70);
    cp.beginPath();
    cp.moveTo(22, 50);
    cp.lineTo(128, 14);
    cp.lineTo(234, 50);
    cp.closePath();
    cp.fill();
    // 5 robed veiled figures
    for (const [fx, tall] of [
      [56, 0],
      [92, 6],
      [128, 16],
      [164, 6],
      [200, 0],
    ]) {
      cp.fillStyle = fx === 128 ? '#bfb49e' : '#15120f';
      cp.beginPath();
      cp.moveTo(fx - 16, 182);
      cp.lineTo(fx - 9, 102 - tall);
      cp.lineTo(fx + 9, 102 - tall);
      cp.lineTo(fx + 16, 182);
      cp.closePath();
      cp.fill();
      cp.fillStyle = '#c8bca6';
      cp.beginPath();
      cp.arc(fx, 92 - tall, 7.5, 0, Math.PI * 2);
      cp.fill();
      cp.fillStyle = '#0c0907';
      cp.fillRect(fx - 4, 90 - tall, 2.2, 2.2);
      cp.fillRect(fx + 1.8, 90 - tall, 2.2, 2.2);
    }
    const vg = cp.createRadialGradient(128, 96, 40, 128, 96, 150);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(8,5,3,0.78)');
    cp.fillStyle = vg;
    cp.fillRect(0, 0, 256, 192);
  }
  const cultPhoto = register(cpC, { repeat: false });

  // 15. Amena's Gravestone marker texture (256x256)
  const [gaC, ga] = makeCanvas(256, 256);
  {
    ga.fillStyle = '#4c5048';
    ga.fillRect(0, 0, 256, 256);
    ga.fillStyle = 'rgba(28, 42, 22, 0.45)';
    ga.fillRect(0, 190, 256, 66);
    ga.strokeStyle = '#252822';
    ga.lineWidth = 6;
    ga.strokeRect(16, 16, 224, 224);
    ga.fillStyle = '#d4ccb8';
    ga.font = 'bold 34px Georgia, serif';
    ga.textAlign = 'center';
    ga.fillText('AMENA', 128, 118);
    ga.font = '22px Georgia, serif';
    ga.fillStyle = '#a8a08e';
    ga.fillText('1981', 128, 158);
  }
  const graveAmena = register(gaC, { repeat: false });

  // 16. AMENA's SKIN texture (sphere-mapped onto the sculpted skull + jaw).
  // Eyes, nose, lips, teeth & tongue are REAL 3D geometry; this only paints skin details whose
  // positions come from faceSpec so they line up exactly with the sculpted surface.
  const [afC, af] = makeCanvas(512, 512, 1);
  {
    const rnd = mulberry32(1981);

    // Run `fn` in a local metre-space centred on head point (x, y): +x right, +y UP, units = metres.
    const faceSpace = (x: number, y: number, fn: () => void) => {
      const { cx, cy } = headToCanvas(x, y, 512, 512);
      const { sx, sy } = canvasScaleAt(y, 512, 512);
      af.save();
      af.translate(cx, cy);
      af.scale(sx, -sy);
      fn();
      af.restore();
    };

    // Deathly grey-green base (paler over the face band, darker toward crown/chin)
    const fg = af.createLinearGradient(0, 0, 0, 512);
    fg.addColorStop(0, '#6c746d');
    fg.addColorStop(0.22, '#a1aba1');
    fg.addColorStop(0.5, '#bac3b7');
    fg.addColorStop(0.78, '#9fa89d');
    fg.addColorStop(1, '#6d756e');
    af.fillStyle = fg;
    af.fillRect(0, 0, 512, 512);

    // Shade the temples / ears (far left & right of the front)
    const sh = af.createLinearGradient(0, 0, 512, 0);
    sh.addColorStop(0, 'rgba(8,6,8,0.8)');
    sh.addColorStop(0.2, 'rgba(8,6,8,0.5)');
    sh.addColorStop(0.34, 'rgba(8,6,8,0)');
    sh.addColorStop(0.66, 'rgba(8,6,8,0)');
    sh.addColorStop(0.8, 'rgba(8,6,8,0.5)');
    sh.addColorStop(1, 'rgba(8,6,8,0.8)');
    af.fillStyle = sh;
    af.fillRect(0, 0, 512, 512);

    // Pores / skin grain
    for (let i = 0; i < 3200; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const a = 0.03 + rnd() * 0.06;
      af.fillStyle = rnd() > 0.5 ? `rgba(22,18,18,${a})` : `rgba(215,225,210,${a * 0.5})`;
      af.fillRect(x, y, 1.3, 1.3);
    }

    // Bruising, livor mortis & decay patches
    for (let i = 0; i < 90; i++) {
      const x = 130 + rnd() * 252;
      const y = 40 + rnd() * 430;
      const r = 8 + rnd() * 34;
      const g = af.createRadialGradient(x, y, 2, x, y, r);
      const tone = rnd();
      if (tone < 0.28) g.addColorStop(0, `rgba(86,20,24,${0.12 + rnd() * 0.16})`);
      else if (tone < 0.55) g.addColorStop(0, `rgba(36,52,44,${0.12 + rnd() * 0.15})`);
      else if (tone < 0.8) g.addColorStop(0, `rgba(64,46,60,${0.1 + rnd() * 0.13})`);
      else g.addColorStop(0, `rgba(120,110,84,${0.08 + rnd() * 0.1})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      af.fillStyle = g;
      af.beginPath();
      af.arc(x, y, r, 0, Math.PI * 2);
      af.fill();
    }

    // Forehead creases
    for (let i = 0; i < 5; i++) {
      const yy = 0.135 + i * 0.012 + rnd() * 0.004;
      faceSpace(0, yy, () => {
        af.strokeStyle = 'rgba(26,18,20,0.4)';
        af.lineWidth = 0.0009 + rnd() * 0.0007;
        af.beginPath();
        af.moveTo(-0.07 + rnd() * 0.01, 0);
        af.quadraticCurveTo(0, (rnd() - 0.5) * 0.004, 0.07 - rnd() * 0.01, (rnd() - 0.5) * 0.003);
        af.stroke();
      });
    }

    // Craquelure cracks across the face
    for (let i = 0; i < 20; i++) {
      const x0 = (rnd() - 0.5) * 0.17;
      const y0 = -0.03 + rnd() * 0.2;
      faceSpace(x0, y0, () => {
        af.strokeStyle = 'rgba(16,10,12,0.62)';
        af.lineWidth = 0.0007 + rnd() * 0.0009;
        af.lineJoin = 'round';
        af.beginPath();
        af.moveTo(0, 0);
        let cx = 0;
        let cy = 0;
        for (let s2 = 0; s2 < 6; s2++) {
          cx += (rnd() - 0.5) * 0.012;
          cy -= 0.004 + rnd() * 0.009;
          af.lineTo(cx, cy);
        }
        af.stroke();
      });
    }

    // Dark purple veins radiating from the eye sockets
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 16; k++) {
        const ang = rnd() * Math.PI * 2;
        faceSpace(sx * EYE_X, EYE_Y, () => {
          af.strokeStyle = `rgba(52,26,56,${0.35 + rnd() * 0.3})`;
          af.lineWidth = 0.0006 + rnd() * 0.0009;
          af.beginPath();
          let px = Math.cos(ang) * 0.026;
          let py = Math.sin(ang) * 0.021;
          af.moveTo(px, py);
          for (let s2 = 0; s2 < 4; s2++) {
            px += Math.cos(ang + (rnd() - 0.5) * 0.9) * (0.006 + rnd() * 0.008);
            py += Math.sin(ang + (rnd() - 0.5) * 0.9) * (0.006 + rnd() * 0.008);
            af.lineTo(px, py);
          }
          af.stroke();
        });
      }
    }

    // Blood tears running from the eyes down the cheeks (stop above the lip line)
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const ox = sx * (EYE_X + (k - 1) * 0.0085 + 0.003);
        const len = 0.085 + rnd() * 0.04;
        const wid = k === 1 ? 0.0052 : 0.0032;
        faceSpace(ox, EYE_Y - 0.016, () => {
          const tg = af.createLinearGradient(0, 0, 0, -len);
          tg.addColorStop(0, 'rgba(14,1,2,0.95)');
          tg.addColorStop(0.35, 'rgba(78,8,11,0.85)');
          tg.addColorStop(0.8, 'rgba(60,6,9,0.5)');
          tg.addColorStop(1, 'rgba(40,4,6,0)');
          af.strokeStyle = tg;
          af.lineWidth = wid;
          af.lineCap = 'round';
          af.beginPath();
          af.moveTo(0, 0);
          af.bezierCurveTo(sx * 0.003, -len * 0.3, -sx * 0.002, -len * 0.62, sx * 0.0015, -len);
          af.stroke();
        });
      }
    }

    // Soft bruised peri-oral staining
    faceSpace(0, MOUTH_LINE_Y - 0.002, () => {
      const g = af.createRadialGradient(0, 0, 0.004, 0, 0, MOUTH_HALF_W * 1.25);
      g.addColorStop(0, 'rgba(56,16,24,0.42)');
      g.addColorStop(0.55, 'rgba(42,20,34,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      af.fillStyle = g;
      af.beginPath();
      af.ellipse(0, 0, MOUTH_HALF_W * 1.35, 0.024, 0, 0, Math.PI * 2);
      af.fill();
    });

    // Chapped corpse-plum vermilion lip tint matching the sculpted Cupid's bow & lower lip
    faceSpace(0, MOUTH_LINE_Y, () => {
      // Upper lip contour
      af.fillStyle = 'rgba(72,28,38,0.68)';
      af.beginPath();
      for (let i = 0; i <= 24; i++) {
        const s = -1 + (2 * i) / 24;
        const x = s * MOUTH_HALF_W;
        const across = Math.pow(Math.max(0, 1 - s * s), 0.72);
        const ax = Math.abs(x);
        const bow =
          0.0068 * across +
          0.0022 * Math.exp(-0.5 * Math.pow((ax - 0.01) / 0.006, 2)) -
          0.0014 * Math.exp(-0.5 * Math.pow(ax / 0.0045, 2));
        const y = mouthSlitY(x) - MOUTH_LINE_Y + bow;
        if (i === 0) af.moveTo(x, y);
        else af.lineTo(x, y);
      }
      for (let i = 24; i >= 0; i--) {
        const s = -1 + (2 * i) / 24;
        const x = s * MOUTH_HALF_W;
        af.lineTo(x, mouthSlitY(x) - MOUTH_LINE_Y - 0.0005);
      }
      af.closePath();
      af.fill();

      // Lower lip contour (slightly fuller)
      af.fillStyle = 'rgba(82,30,42,0.64)';
      af.beginPath();
      for (let i = 0; i <= 24; i++) {
        const s = -1 + (2 * i) / 24;
        const x = s * MOUTH_HALF_W;
        const y = mouthSlitY(x) - MOUTH_LINE_Y + 0.0005;
        if (i === 0) af.moveTo(x, y);
        else af.lineTo(x, y);
      }
      for (let i = 24; i >= 0; i--) {
        const s = -1 + (2 * i) / 24;
        const x = s * MOUTH_HALF_W;
        const across = Math.pow(Math.max(0, 1 - s * s), 0.72);
        const y = mouthSlitY(x) - MOUTH_LINE_Y - 0.0092 * across;
        af.lineTo(x, y);
      }
      af.closePath();
      af.fill();

      // Fine vertical lip cracks
      af.strokeStyle = 'rgba(20,5,8,0.58)';
      af.lineWidth = 0.00075;
      for (let i = -8; i <= 8; i++) {
        const x = i * (MOUTH_HALF_W / 9.5) + (rnd() - 0.5) * 0.0015;
        const s = x / MOUTH_HALF_W;
        const across = Math.max(0, 1 - s * s);
        const sy = mouthSlitY(x) - MOUTH_LINE_Y;
        af.beginPath();
        af.moveTo(x, sy + 0.005 * across);
        af.lineTo(x + (rnd() - 0.5) * 0.001, sy - 0.0068 * across);
        af.stroke();
      }
    });

    // Dried blood running cleanly from the exact mouth corners & dripping off the chin
    for (const sx of [-1, 1]) {
      const cornerX = sx * (MOUTH_HALF_W - 0.002);
      const cornerY = mouthSlitY(cornerX);
      faceSpace(cornerX, cornerY - 0.001, () => {
        const len = 0.056 + rnd() * 0.016;
        const bg = af.createLinearGradient(0, 0, 0, -len);
        bg.addColorStop(0, 'rgba(72,7,10,0.88)');
        bg.addColorStop(0.55, 'rgba(54,6,9,0.52)');
        bg.addColorStop(1, 'rgba(30,4,6,0)');
        af.strokeStyle = bg;
        af.lineWidth = 0.0038;
        af.lineCap = 'round';
        af.beginPath();
        af.moveTo(0, 0);
        af.quadraticCurveTo(sx * 0.003, -len * 0.5, sx * 0.001, -len);
        af.stroke();
      });
    }
    for (const dx of [-0.012, 0.004, 0.017]) {
      faceSpace(dx, -0.1, () => {
        const len = 0.02 + rnd() * 0.018;
        const bg = af.createLinearGradient(0, 0.01, 0, -len);
        bg.addColorStop(0, 'rgba(70,8,12,0.0)');
        bg.addColorStop(0.3, 'rgba(78,9,13,0.85)');
        bg.addColorStop(1, 'rgba(34,4,6,0.2)');
        af.strokeStyle = bg;
        af.lineWidth = 0.004 + rnd() * 0.0025;
        af.lineCap = 'round';
        af.beginPath();
        af.moveTo(0, 0.01);
        af.lineTo(0, -len);
        af.stroke();
      });
    }

    // Soft vignette
    const vig = af.createRadialGradient(256, 270, 90, 256, 280, 300);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.4)');
    af.fillStyle = vig;
    af.fillRect(0, 0, 512, 512);
  }
  const amenaFace = register(afC, { repeat: false });

  // 16b. AMENA's EYEBALL texture (sphere-mapped; front of the eye = canvas (64, 64) of 256x128)
  const [eyC, ey] = makeCanvas(256, 128, 1);
  {
    const rnd = mulberry32(2025);
    // Jaundiced, dull sclera
    ey.fillStyle = '#d3ccab';
    ey.fillRect(0, 0, 256, 128);
    const sg = ey.createRadialGradient(64, 64, 10, 64, 64, 56);
    sg.addColorStop(0, 'rgba(255,250,225,0.35)');
    sg.addColorStop(0.6, 'rgba(0,0,0,0)');
    sg.addColorStop(1, 'rgba(90,60,30,0.35)');
    ey.fillStyle = sg;
    ey.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 300; i++) {
      ey.fillStyle = `rgba(110,90,50,${0.03 + rnd() * 0.05})`;
      ey.fillRect(rnd() * 256, rnd() * 128, 2, 2);
    }
    // Inflamed red haze toward the edges
    const rg = ey.createRadialGradient(64, 64, 20, 64, 64, 62);
    rg.addColorStop(0, 'rgba(150,26,26,0)');
    rg.addColorStop(1, 'rgba(150,26,26,0.38)');
    ey.fillStyle = rg;
    ey.fillRect(0, 0, 256, 128);
    // Bloodshot veins creeping in from the corners
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const ang = (rnd() - 0.5) * 1.9 + (side > 0 ? 0 : Math.PI);
      let px = 64 + Math.cos(ang) * 46;
      let py = 64 + Math.sin(ang) * 40;
      ey.strokeStyle = `rgba(150,22,24,${0.4 + rnd() * 0.35})`;
      ey.lineWidth = 0.7 + rnd() * 0.8;
      ey.beginPath();
      ey.moveTo(px, py);
      for (let s2 = 0; s2 < 5; s2++) {
        px -= Math.cos(ang) * (4 + rnd() * 6) + (rnd() - 0.5) * 4;
        py -= Math.sin(ang) * (4 + rnd() * 6) + (rnd() - 0.5) * 4;
        ey.lineTo(px, py);
      }
      ey.stroke();
    }
    // Milky dead iris
    const ig = ey.createRadialGradient(64, 64, 2, 64, 64, 19);
    ig.addColorStop(0, '#c9d3d2');
    ig.addColorStop(0.55, '#97a6ab');
    ig.addColorStop(0.88, '#56666c');
    ig.addColorStop(1, '#222c30');
    ey.fillStyle = ig;
    ey.beginPath();
    ey.arc(64, 64, 18, 0, Math.PI * 2);
    ey.fill();
    // Radial iris fibres
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + rnd() * 0.05;
      ey.strokeStyle = rnd() > 0.5 ? 'rgba(25,34,38,0.35)' : 'rgba(225,235,238,0.28)';
      ey.lineWidth = 0.7;
      ey.beginPath();
      ey.moveTo(64 + Math.cos(a) * 5, 64 + Math.sin(a) * 5);
      ey.lineTo(64 + Math.cos(a) * 17, 64 + Math.sin(a) * 17);
      ey.stroke();
    }
    // Dark limbal ring
    ey.strokeStyle = 'rgba(14,18,20,0.9)';
    ey.lineWidth = 2.6;
    ey.beginPath();
    ey.arc(64, 64, 18, 0, Math.PI * 2);
    ey.stroke();
    // Pinpoint pupil
    ey.fillStyle = '#020202';
    ey.beginPath();
    ey.arc(64, 64, 3.1, 0, Math.PI * 2);
    ey.fill();
    // Cataract film + wet highlight
    ey.fillStyle = 'rgba(228,234,238,0.16)';
    ey.beginPath();
    ey.arc(64, 64, 17, 0, Math.PI * 2);
    ey.fill();
    ey.fillStyle = 'rgba(255,250,240,0.85)';
    ey.beginPath();
    ey.arc(57.5, 57.5, 2.4, 0, Math.PI * 2);
    ey.fill();
    ey.fillStyle = 'rgba(255,250,240,0.4)';
    ey.beginPath();
    ey.arc(71, 70, 1.4, 0, Math.PI * 2);
    ey.fill();
  }
  const amenaEye = register(eyC, { repeat: false });

  // 17. Amena's dirty burial shroud / vintage white gown (512x512)
  const [asC, as] = makeCanvas(256, 256, 0.5);
  {
    const rnd = mulberry32(1982);
    const g = as.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#c8c3b6');
    g.addColorStop(0.45, '#b6b0a0');
    g.addColorStop(0.76, '#847b6c');
    g.addColorStop(0.92, '#43382e');
    g.addColorStop(1, '#221814');
    as.fillStyle = g;
    as.fillRect(0, 0, 512, 512);

    // Vertical drapery folds
    for (let x = 0; x < 512; x += 4) {
      const wave = Math.sin((x / 512) * Math.PI * 22) * 0.5 + 0.5;
      as.fillStyle = `rgba(22, 20, 18, ${wave * 0.24})`;
      as.fillRect(x, 0, 4, 512);
    }
    // Antique lace band near chest & lower hem
    as.strokeStyle = 'rgba(235, 228, 212, 0.28)';
    as.lineWidth = 2;
    for (let x = 0; x < 512; x += 16) {
      as.beginPath();
      as.arc(x + 8, 120, 7, 0, Math.PI * 2);
      as.stroke();
      as.beginPath();
      as.arc(x + 8, 410, 7, 0, Math.PI * 2);
      as.stroke();
    }
    // Grave-dirt & dried blood stains
    for (let i = 0; i < 60; i++) {
      const x = rnd() * 512;
      const y = 180 + rnd() * 332;
      const r = 8 + rnd() * 36;
      const blood = rnd() < 0.28;
      const sg = as.createRadialGradient(x, y, 2, x, y, r);
      sg.addColorStop(
        0,
        blood ? `rgba(74, 14, 12, ${0.22 + rnd() * 0.25})` : `rgba(38, 32, 24, ${0.18 + rnd() * 0.25})`
      );
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      as.fillStyle = sg;
      as.beginPath();
      as.arc(x, y, r, 0, Math.PI * 2);
      as.fill();
    }
    // Dried bloody smear & clutching handprint streaks on burial shroud
    for (const [hx, hy] of [[180, 270], [312, 315]]) {
      as.fillStyle = 'rgba(58, 8, 8, 0.42)';
      as.beginPath();
      as.ellipse(hx, hy, 18, 22, 0.1, 0, Math.PI * 2);
      as.fill();
      for (let f = -2; f <= 2; f++) {
        as.fillRect(hx + f * 7 - 2, hy + 14, 4, 24 + Math.abs(f) * 4);
      }
    }
  }
  const amenaShroud = register(asC);

  // 18. Amena's frayed translucent outer veil (256x256 with alpha)
  const [avC, av] = makeCanvas(256, 256);
  {
    const rnd = mulberry32(1983);
    const g = av.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(205, 200, 188, 0.88)');
    g.addColorStop(0.65, 'rgba(165, 158, 144, 0.72)');
    g.addColorStop(0.92, 'rgba(92, 84, 74, 0.35)');
    g.addColorStop(1, 'rgba(40, 34, 28, 0)');
    av.fillStyle = g;
    av.fillRect(0, 0, 256, 256);
    // Ragged torn strips at bottom
    av.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 34; i++) {
      const x = rnd() * 256;
      const h = 24 + rnd() * 75;
      av.beginPath();
      av.moveTo(x - 6, 256);
      av.lineTo(x, 256 - h);
      av.lineTo(x + 6, 256);
      av.closePath();
      av.fill();
    }
    av.globalCompositeOperation = 'source-over';
  }
  const amenaVeil = register(avC, { repeat: false });

  // 19. Mosquito net (kelambu) sheer gauze (128x128)
  const [mnC, mn] = makeCanvas(128, 128);
  {
    mn.fillStyle = 'rgba(210, 204, 188, 0.16)';
    mn.fillRect(0, 0, 128, 128);
    mn.strokeStyle = 'rgba(225, 218, 202, 0.24)';
    mn.lineWidth = 1;
    for (let i = 0; i < 128; i += 6) {
      mn.beginPath();
      mn.moveTo(i, 0);
      mn.lineTo(i, 128);
      mn.moveTo(0, i);
      mn.lineTo(128, i);
      mn.stroke();
    }
  }
  const mosquitoNet = register(mnC, { rx: 4, ry: 3 });

  // 20. Soft radial glow sprite & mist sprite
  const [gsC, gs] = makeCanvas(128, 128);
  {
    const g = gs.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 250, 235, 1)');
    g.addColorStop(0.28, 'rgba(255, 215, 145, 0.55)');
    g.addColorStop(0.65, 'rgba(255, 160, 70, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gs.fillStyle = g;
    gs.fillRect(0, 0, 128, 128);
  }
  const glowSprite = register(gsC, { repeat: false });

  const [msC, ms] = makeCanvas(128, 128);
  {
    const g = ms.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, 'rgba(130, 158, 182, 0.34)');
    g.addColorStop(0.55, 'rgba(90, 118, 142, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ms.fillStyle = g;
    ms.fillRect(0, 0, 128, 128);
  }
  const mistSprite = register(msC, { repeat: false });

  // 21. Grandfather clock dial (128x128)
  const [cfC, cf] = makeCanvas(128, 128);
  {
    cf.fillStyle = '#d4c6a3';
    cf.beginPath();
    cf.arc(64, 64, 60, 0, Math.PI * 2);
    cf.fill();
    cf.strokeStyle = '#2b1e12';
    cf.lineWidth = 5;
    cf.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      cf.beginPath();
      cf.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
      cf.lineTo(64 + Math.cos(a) * 54, 64 + Math.sin(a) * 54);
      cf.lineWidth = i % 3 === 0 ? 4 : 2;
      cf.stroke();
    }
    // Frozen near 3:00 AM (witching hour)
    cf.lineWidth = 4;
    cf.beginPath();
    cf.moveTo(64, 64);
    cf.lineTo(96, 64);
    cf.moveTo(64, 64);
    cf.lineTo(62, 22);
    cf.stroke();
  }
  const clockFace = register(cfC, { repeat: false });

  return {
    wallFull,
    wallUpper,
    wallBump,
    tegelFloor,
    tegelBump,
    woodFloor,
    woodDark,
    woodBump,
    kitchenTile,
    ceiling,
    courtyardGround,
    mossyBrick,
    mossyBrickBump,
    wardrobeDoor,
    frontDoor,
    windowGlass,
    batikRug,
    occultSigil,
    portraitNormal,
    portraitCursed,
    cultPhoto,
    graveAmena,
    amenaFace,
    amenaEye,
    amenaShroud,
    amenaVeil,
    mosquitoNet,
    glowSprite,
    mistSprite,
    clockFace,
    cloneRepeat,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
