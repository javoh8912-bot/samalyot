import * as THREE from 'three';
import { AircraftSkin } from '../data/types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Deterministic fast PRNG for crisp repeatable textures
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const skinCache = new Map<string, { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }>();

/** Procedural PBR aircraft skin set: panel lines, rivets, camo/livery, weathering, soot, and bump/roughness maps. */
export function getAircraftPBR(skin: AircraftSkin) {
  const key = `${skin.id}_${skin.primary}_${skin.secondary}_${skin.accent}_${skin.pattern}`;
  const cached = skinCache.get(key);
  if (cached) return cached;

  const size = 512;
  const [ac, actx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = mulberry32(key.split('').reduce((s, ch) => s + ch.charCodeAt(0) * 31, 17));

  // Base albedo
  actx.fillStyle = skin.primary;
  actx.fillRect(0, 0, size, size);

  // Subtle tonal panel variation
  const cols = 8;
  const rows = 8;
  const pw = size / cols;
  const ph = size / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const v = (rand() - 0.5) * 0.1;
      actx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
      actx.fillRect(x * pw, y * ph, pw, ph);
    }
  }

  // Pattern overlays
  if (skin.pattern === 'camo') {
    actx.fillStyle = skin.secondary;
    for (let i = 0; i < 16; i++) {
      actx.beginPath();
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 38 + rand() * 88;
      const ry = 22 + rand() * 54;
      actx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      actx.globalAlpha = 0.65;
      actx.fill();
    }
    actx.globalAlpha = 1;
  } else if (skin.pattern === 'stealth') {
    // Angular RAM facet stripes
    actx.fillStyle = skin.secondary;
    actx.globalAlpha = 0.55;
    for (let i = 0; i < 6; i++) {
      actx.beginPath();
      const y = i * 90;
      actx.moveTo(0, y);
      actx.lineTo(size * 0.5, y + 36);
      actx.lineTo(size, y - 12);
      actx.lineTo(size, y + 34);
      actx.lineTo(size * 0.5, y + 72);
      actx.lineTo(0, y + 30);
      actx.closePath();
      actx.fill();
    }
    actx.globalAlpha = 1;
  } else if (skin.pattern === 'ace') {
    // Crisp squadron chevron stripes
    actx.fillStyle = skin.secondary;
    actx.fillRect(0, size * 0.34, size, size * 0.22);
    actx.fillStyle = skin.accent;
    actx.fillRect(0, size * 0.31, size, 12);
    actx.fillRect(0, size * 0.56, size, 10);
    actx.beginPath();
    actx.moveTo(size * 0.15, 0);
    actx.lineTo(size * 0.32, 0);
    actx.lineTo(size * 0.65, size);
    actx.lineTo(size * 0.48, size);
    actx.closePath();
    actx.globalAlpha = 0.32;
    actx.fill();
    actx.globalAlpha = 1;
  } else {
    // Tactical two-tone spine band
    actx.fillStyle = skin.secondary;
    actx.globalAlpha = 0.42;
    actx.fillRect(0, size * 0.42, size, size * 0.16);
    actx.globalAlpha = 1;
    actx.fillStyle = skin.accent;
    actx.fillRect(0, size * 0.49, size, 5);
  }

  // Bump base (mid-high grey) & roughness base
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, size, size);
  const rBase = Math.round(skin.roughness * 255);
  rctx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
  rctx.fillRect(0, 0, size, size);

  // Recessed panel seams + rivets
  actx.strokeStyle = 'rgba(10, 14, 20, 0.42)';
  actx.lineWidth = 1.5;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 2;
  rctx.strokeStyle = '#f0f0f0';
  rctx.lineWidth = 2;

  for (let x = 0; x <= cols; x++) {
    const px = x * pw;
    actx.beginPath(); actx.moveTo(px, 0); actx.lineTo(px, size); actx.stroke();
    bctx.beginPath(); bctx.moveTo(px, 0); bctx.lineTo(px, size); bctx.stroke();
    rctx.beginPath(); rctx.moveTo(px, 0); rctx.lineTo(px, size); rctx.stroke();
  }
  for (let y = 0; y <= rows; y++) {
    const py = y * ph;
    actx.beginPath(); actx.moveTo(0, py); actx.lineTo(size, py); actx.stroke();
    bctx.beginPath(); bctx.moveTo(0, py); bctx.lineTo(size, py); bctx.stroke();
    rctx.beginPath(); rctx.moveTo(0, py); rctx.lineTo(size, py); rctx.stroke();
  }

  // Sub-hatches & access doors
  for (let i = 0; i < 18; i++) {
    const hx = Math.floor(rand() * cols) * pw + 8;
    const hy = Math.floor(rand() * rows) * ph + 8;
    const hw = 18 + rand() * 24;
    const hh = 14 + rand() * 22;
    actx.strokeStyle = 'rgba(12, 16, 22, 0.35)';
    actx.strokeRect(hx, hy, hw, hh);
    bctx.strokeStyle = '#525252';
    bctx.strokeRect(hx, hy, hw, hh);
  }

  // Rivets along seams
  actx.fillStyle = 'rgba(0,0,0,0.28)';
  bctx.fillStyle = '#606060';
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < size; x += 12) {
      actx.fillRect(x, y * ph + 4, 1.5, 1.5);
      actx.fillRect(x, (y + 1) * ph - 5, 1.5, 1.5);
      bctx.fillRect(x, y * ph + 4, 1.5, 1.5);
    }
  }

  // Airflow weathering streaks & subtle micro-scratches
  for (let i = 0; i < 90; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const len = 18 + rand() * 55;
    const dark = rand() > 0.35;
    actx.strokeStyle = dark ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    actx.lineWidth = 1 + rand() * 1.5;
    actx.beginPath();
    actx.moveTo(sx, sy);
    actx.lineTo(sx + len, sy + (rand() - 0.5) * 2);
    actx.stroke();
    rctx.strokeStyle = dark ? 'rgba(255,255,255,0.09)' : 'rgba(40,40,40,0.08)';
    rctx.beginPath();
    rctx.moveTo(sx, sy);
    rctx.lineTo(sx + len, sy);
    rctx.stroke();
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const result = {
    map: wrap(ac, true),
    bumpMap: wrap(bc, false),
    roughnessMap: wrap(rc, false),
  };
  skinCache.set(key, result);
  return result;
}

let cachedCloud: THREE.CanvasTexture | null = null;
export function getCloudTexture(): THREE.CanvasTexture {
  if (cachedCloud) return cachedCloud;
  const [c, ctx] = makeCanvas(256, 256);
  const rand = mulberry32(404);
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 14; i++) {
    const x = 80 + rand() * 96;
    const y = 92 + rand() * 72;
    const r = 42 + rand() * 54;
    const g = ctx.createRadialGradient(x, y - r * 0.18, r * 0.08, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.55, 'rgba(240,245,252,0.18)');
    g.addColorStop(1, 'rgba(220,232,245,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedCloud = new THREE.CanvasTexture(c);
  cachedCloud.colorSpace = THREE.SRGBColorSpace;
  return cachedCloud;
}

let cachedGlow: THREE.CanvasTexture | null = null;
export function getGlowTexture(): THREE.CanvasTexture {
  if (cachedGlow) return cachedGlow;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  cachedGlow = new THREE.CanvasTexture(c);
  return cachedGlow;
}

let cachedRunway: THREE.CanvasTexture | null = null;
export function getRunwayTexture(): THREE.CanvasTexture {
  if (cachedRunway) return cachedRunway;
  const [c, ctx] = makeCanvas(256, 1024);
  ctx.fillStyle = '#2d3238';
  ctx.fillRect(0, 0, 256, 1024);
  // Subtle asphalt grain & tire marks
  const rand = mulberry32(99);
  for (let i = 0; i < 1800; i++) {
    const v = 35 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    ctx.fillRect(rand() * 256, rand() * 1024, 2, 2);
  }
  ctx.fillStyle = 'rgba(15,15,15,0.35)';
  ctx.fillRect(96, 120, 64, 780);
  // Edge lines
  ctx.fillStyle = '#e6edf3';
  ctx.fillRect(14, 0, 8, 1024);
  ctx.fillRect(234, 0, 8, 1024);
  // Threshold bars
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(36 + i * 32, 24, 18, 68);
    ctx.fillRect(36 + i * 32, 932, 18, 68);
  }
  // Centerline dashes
  for (let y = 160; y < 860; y += 68) {
    ctx.fillRect(123, y, 10, 38);
  }
  // Runway number "09"
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('09', 128, 145);
  cachedRunway = new THREE.CanvasTexture(c);
  cachedRunway.colorSpace = THREE.SRGBColorSpace;
  cachedRunway.anisotropy = 4;
  return cachedRunway;
}

let cachedHangarFloor: THREE.CanvasTexture | null = null;
export function getHangarFloorTexture(): THREE.CanvasTexture {
  if (cachedHangarFloor) return cachedHangarFloor;
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#202833';
  ctx.fillRect(0, 0, 512, 512);
  const rand = mulberry32(77);
  for (let i = 0; i < 2500; i++) {
    const v = 26 + Math.floor(rand() * 20);
    ctx.fillStyle = `rgb(${v},${v + 6},${v + 12})`;
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  // Hazard bay circle hint
  ctx.strokeStyle = 'rgba(255, 132, 36, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 472);
  cachedHangarFloor = new THREE.CanvasTexture(c);
  cachedHangarFloor.wrapS = THREE.RepeatWrapping;
  cachedHangarFloor.wrapT = THREE.RepeatWrapping;
  cachedHangarFloor.repeat.set(8, 8);
  cachedHangarFloor.colorSpace = THREE.SRGBColorSpace;
  return cachedHangarFloor;
}

const bldgCache = new Map<string, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();
export function getBuildingTexture(night: boolean, variant: number) {
  const key = `${night ? 'n' : 'd'}_${variant}`;
  const existing = bldgCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(128, 256);
  const [ec, ectx] = makeCanvas(128, 256);
  const rand = mulberry32(variant * 1337 + (night ? 9 : 1));

  ctx.fillStyle = night ? '#121926' : ['#7b8794', '#9aa5b1', '#616e7c'][variant % 3];
  ctx.fillRect(0, 0, 128, 256);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 128, 256);

  const cols = 8;
  const rows = 20;
  const cw = 128 / cols;
  const ch = 256 / rows;
  const neonColors = ['#ffd97d', '#9be7ff', '#ffffff', '#ff9e64', '#5ef2d6'];

  for (let r = 0; r < rows; r++) {
    const floorLit = rand() > 0.38;
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 2;
      const wy = r * ch + 2;
      const ww = cw - 4;
      const wh = ch - 5;
      if (night) {
        const on = floorLit ? rand() > 0.25 : rand() > 0.86;
        if (on) {
          const colHex = neonColors[Math.floor(rand() * neonColors.length)];
          ctx.fillStyle = colHex;
          ectx.fillStyle = colHex;
          ctx.fillRect(wx, wy, ww, wh);
          ectx.fillRect(wx, wy, ww, wh);
        } else {
          ctx.fillStyle = '#1d2a3d';
          ctx.fillRect(wx, wy, ww, wh);
        }
      } else {
        const tint = 110 + Math.floor(rand() * 45);
        ctx.fillStyle = `rgb(${tint - 25},${tint},${tint + 25})`;
        ctx.fillRect(wx, wy, ww, wh);
      }
    }
  }

  // Structural mullions
  ctx.fillStyle = night ? 'rgba(8,12,20,0.6)' : 'rgba(40,48,58,0.45)';
  for (let r = 0; r < rows; r += 5) {
    ctx.fillRect(0, r * ch, 128, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const res = { map, emissiveMap };
  bldgCache.set(key, res);
  return res;
}
