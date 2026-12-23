// Block registry + procedural 16px texture atlas (colour, emissive, roughness).
import * as THREE from 'three';

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, ASPHALT: 4, ROADLINE: 5, SIDEWALK: 6, CONCRETE: 7, BRICK: 8,
  DARKWALL: 9, WIN_LIT: 10, WIN_DARK: 11, ROOF: 12, PLANKS: 13, METAL: 14, LAMP: 15, LEAVES: 16, LOG: 17,
  SCREEN: 18, LED: 19, MOONROCK: 20, BEACON: 21, VAULT: 22, CRATE: 23, NEON_PINK: 24, NEON_CYAN: 25,
  SAND: 26, CRACKED: 27, PANEL_WHITE: 28, CHIP: 29, GOLD: 30, WIN_COOL: 31, NEON_RED: 32, QUAY: 33,
  BOOKS: 34, NEON_AMBER: 35, CROSSWALK: 36,
};

const TILE = 16, COLS = 8;
// tile name -> index, assigned on draw
const tiles = {};
const drawers = [];
function tile(name, fn, { emissive = null, rough = 0.9 } = {}) { tiles[name] = drawers.length; drawers.push({ fn, emissive, rough }); }

// seeded rng so textures are stable
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, ((n >> 16) & 255) * k)), gg = Math.min(255, Math.max(0, ((n >> 8) & 255) * k)), b = Math.min(255, Math.max(0, (n & 255) * k));
  return `rgb(${r | 0},${gg | 0},${b | 0})`;
};
const noiseFill = (g, base, amt = 0.12) => { for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) px(g, x, y, shade(base, 1 - amt + rnd() * amt * 2)); };

tile('grass_top', g => { noiseFill(g, '#3f6b34', 0.18); for (let i = 0; i < 18; i++) px(g, rnd() * 16 | 0, rnd() * 16 | 0, '#2f5527'); });
tile('grass_side', g => { noiseFill(g, '#5a4632', 0.15); for (let x = 0; x < 16; x++) { const h = 3 + (rnd() * 3 | 0); for (let y = 0; y < h; y++) px(g, x, y, shade('#3f6b34', 0.85 + rnd() * 0.3)); } });
tile('dirt', g => noiseFill(g, '#5a4632', 0.18));
tile('stone', g => { noiseFill(g, '#6d6f75', 0.16); for (let i = 0; i < 10; i++) px(g, rnd() * 16 | 0, rnd() * 16 | 0, '#55575c'); });
tile('asphalt', g => { noiseFill(g, '#26272b', 0.22); for (let i = 0; i < 14; i++) px(g, rnd() * 16 | 0, rnd() * 16 | 0, '#3a3b40'); }, { rough: 0.32 });
tile('roadline', g => { noiseFill(g, '#26272b', 0.22); for (let y = 6; y < 10; y++) for (let x = 2; x < 14; x++) px(g, x, y, shade('#d9b44a', 0.9 + rnd() * 0.2)); }, { rough: 0.3 });
tile('crosswalk', g => { noiseFill(g, '#26272b', 0.22); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x >> 2) % 2 === 0) px(g, x, y, shade('#cfcfcf', 0.85 + rnd() * 0.2)); }, { rough: 0.3 });
tile('sidewalk', g => { noiseFill(g, '#77777c', 0.1); g.fillStyle = '#5e5e63'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(0, 8, 16, 1); }, { rough: 0.45 });
tile('concrete', g => { noiseFill(g, '#8b8a87', 0.08); g.fillStyle = '#7a7976'; g.fillRect(0, 15, 16, 1); });
tile('brick', g => { noiseFill(g, '#6e2f27', 0.12); g.fillStyle = '#3d2420'; for (let y = 0; y < 16; y += 4) { g.fillRect(0, y, 16, 1); for (let x = (y / 4) % 2 ? 4 : 0; x < 16; x += 8) g.fillRect(x, y, 1, 4); } });
tile('cracked', g => { drawers[tiles.brick].fn(g); g.fillStyle = '#1a0f0d'; let x = 3, y = 1; for (let i = 0; i < 14; i++) { g.fillRect(x, y, 1, 1); x += rnd() < 0.5 ? 1 : 0; y += 1; if (rnd() < 0.3) x -= 1; } g.fillRect(10, 6, 4, 1); g.fillRect(9, 7, 1, 3); });
tile('darkwall', g => { noiseFill(g, '#2c3038', 0.08); g.fillStyle = '#22252c'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(8, 0, 1, 16); });
const windowTile = (pane, frame, lit) => g => {
  g.fillStyle = frame; g.fillRect(0, 0, 16, 16);
  for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) px(g, x, y, shade(pane, (lit ? 0.85 : 0.7) + rnd() * 0.3 - (y > 8 && lit ? 0.12 : 0)));
  g.fillStyle = frame; g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 1);
};
tile('win_lit', windowTile('#ffcf7a', '#2c2a28', true), { emissive: 'self', rough: 0.2 });
tile('win_cool', windowTile('#cfe6ff', '#2a2d33', true), { emissive: 'self', rough: 0.2 });
tile('win_dark', windowTile('#1d2a3d', '#2c2a28', false), { rough: 0.15 });
tile('roof', g => { noiseFill(g, '#2a2a2d', 0.15); for (let i = 0; i < 6; i++) px(g, rnd() * 16 | 0, rnd() * 16 | 0, '#454549'); }, { rough: 0.6 });
tile('planks', g => { noiseFill(g, '#7a5a3a', 0.1); g.fillStyle = '#4d3823'; for (let y = 3; y < 16; y += 4) g.fillRect(0, y, 16, 1); for (let y = 0; y < 16; y += 4) g.fillRect((y * 5) % 16, y, 1, 4); });
tile('metal', g => { noiseFill(g, '#5f666f', 0.06); g.fillStyle = '#7f8791'; g.fillRect(0, 0, 16, 1); g.fillStyle = '#41464d'; g.fillRect(0, 15, 16, 1); px(g, 2, 2, '#9aa2ad'); px(g, 13, 2, '#9aa2ad'); px(g, 2, 13, '#9aa2ad'); px(g, 13, 13, '#9aa2ad'); }, { rough: 0.4 });
tile('lamp', g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); px(g, x, y, shade('#fff1c9', 1.05 - d / 20)); } }, { emissive: 'self' });
tile('leaves', g => { noiseFill(g, '#2d5a2a', 0.25); for (let i = 0; i < 30; i++) px(g, rnd() * 16 | 0, rnd() * 16 | 0, '#1e3f1d'); });
tile('log_side', g => { noiseFill(g, '#4b3621', 0.12); g.fillStyle = '#3a2918'; for (let x = 1; x < 16; x += 3) g.fillRect(x, 0, 1, 16); });
tile('log_top', g => { noiseFill(g, '#8a6a45', 0.08); g.strokeStyle = '#5f4630'; g.strokeRect(3.5, 3.5, 9, 9); g.strokeRect(6.5, 6.5, 3, 3); });
tile('screen', g => { g.fillStyle = '#0b1a1f'; g.fillRect(0, 0, 16, 16); for (let y = 2; y < 14; y += 2) { const w = 3 + (rnd() * 9 | 0); for (let x = 2; x < 2 + w; x++) px(g, x, y, shade('#53f2ff', 0.7 + rnd() * 0.4)); } }, { emissive: 'self', rough: 0.15 });
tile('led', g => { g.fillStyle = '#16191e'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#23272e'; for (let y = 1; y < 16; y += 3) g.fillRect(1, y, 14, 2); for (let y = 1; y < 16; y += 3) for (let x = 2; x < 14; x += 3) if (rnd() < 0.6) px(g, x, y, rnd() < 0.7 ? '#3dff8b' : '#4fb8ff'); }, { emissive: 'dots', rough: 0.35 });
tile('moonrock', g => { noiseFill(g, '#8d8c88', 0.14); for (let i = 0; i < 4; i++) { const cx = rnd() * 16, cy = rnd() * 16, r = 1 + rnd() * 2; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot(x - cx, y - cy) < r) px(g, x, y, '#6c6b68'); } });
tile('beacon', g => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(g, x, y, shade('#ff3b30', 1.1 - Math.hypot(x - 7.5, y - 7.5) / 18)); }, { emissive: 'self' });
tile('vault', g => { noiseFill(g, '#4a5058', 0.05); g.fillStyle = '#2c3036'; g.fillRect(0, 0, 16, 2); g.fillRect(0, 14, 16, 2); for (let x = 1; x < 16; x += 4) { px(g, x, 0, '#8a929c'); px(g, x, 15, '#8a929c'); } }, { rough: 0.35 });
tile('crate', g => { noiseFill(g, '#8a6a3d', 0.1); g.fillStyle = '#5a4123'; g.fillRect(0, 0, 16, 2); g.fillRect(0, 14, 16, 2); g.fillRect(0, 0, 2, 16); g.fillRect(14, 0, 2, 16); for (let i = 0; i < 14; i++) g.fillRect(1 + i, 1 + i, 2, 1); });
const neon = c => g => { g.fillStyle = '#120a10'; g.fillRect(0, 0, 16, 16); for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) px(g, x, y, shade(c, 0.9 + rnd() * 0.15)); };
tile('neon_pink', neon('#ff4fb8'), { emissive: 'self' });
tile('neon_cyan', neon('#3ff0ff'), { emissive: 'self' });
tile('neon_red', neon('#ff3346'), { emissive: 'self' });
tile('neon_amber', neon('#ffb340'), { emissive: 'self' });
tile('sand', g => noiseFill(g, '#b9a77c', 0.1));
tile('panel_white', g => { noiseFill(g, '#d9dde2', 0.05); g.fillStyle = '#aeb3ba'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); }, { rough: 0.3 });
tile('chip', g => { noiseFill(g, '#111216', 0.1); g.fillStyle = '#1f2128'; g.fillRect(3, 3, 10, 10); for (let i = 4; i < 12; i += 2) { px(g, i, 6, '#3ff0ff'); px(g, 6, i, '#3ff0ff'); } }, { emissive: 'dots', rough: 0.3 });
tile('gold', g => { noiseFill(g, '#c9a23a', 0.12); g.fillStyle = '#e8c766'; g.fillRect(0, 0, 16, 2); }, { rough: 0.3 });
tile('quay', g => { noiseFill(g, '#58595e', 0.12); g.fillStyle = '#3f4045'; for (let y = 0; y < 16; y += 8) { g.fillRect(0, y, 16, 1); g.fillRect(y ? 8 : 0, y, 1, 8); } });
tile('books', g => { g.fillStyle = '#3a2918'; g.fillRect(0, 0, 16, 16); const cols = ['#7a2b2b', '#2b4a7a', '#2b6a3f', '#7a6a2b', '#5a2b6a']; for (const y0 of [1, 9]) for (let x = 1; x < 15;) { const w = 1 + (rnd() * 2 | 0); g.fillStyle = cols[rnd() * cols.length | 0]; g.fillRect(x, y0, w, 6); x += w; } });

// block -> [top, side, bottom]
const FACES = {
  [B.GRASS]: ['grass_top', 'grass_side', 'dirt'], [B.DIRT]: ['dirt'], [B.STONE]: ['stone'], [B.ASPHALT]: ['asphalt'],
  [B.ROADLINE]: ['roadline', 'asphalt', 'asphalt'], [B.CROSSWALK]: ['crosswalk', 'asphalt', 'asphalt'], [B.SIDEWALK]: ['sidewalk'], [B.CONCRETE]: ['concrete'], [B.BRICK]: ['brick'],
  [B.DARKWALL]: ['darkwall'], [B.WIN_LIT]: ['concrete', 'win_lit', 'concrete'], [B.WIN_DARK]: ['concrete', 'win_dark', 'concrete'],
  [B.WIN_COOL]: ['panel_white', 'win_cool', 'panel_white'], [B.ROOF]: ['roof'], [B.PLANKS]: ['planks'], [B.METAL]: ['metal'], [B.LAMP]: ['lamp'],
  [B.LEAVES]: ['leaves'], [B.LOG]: ['log_top', 'log_side', 'log_top'], [B.SCREEN]: ['metal', 'screen', 'metal'], [B.LED]: ['metal', 'led', 'metal'],
  [B.MOONROCK]: ['moonrock'], [B.BEACON]: ['beacon'], [B.VAULT]: ['vault'], [B.CRATE]: ['crate'], [B.NEON_PINK]: ['neon_pink'],
  [B.NEON_CYAN]: ['neon_cyan'], [B.NEON_RED]: ['neon_red'], [B.NEON_AMBER]: ['neon_amber'], [B.SAND]: ['sand'], [B.CRACKED]: ['cracked'],
  [B.PANEL_WHITE]: ['panel_white'], [B.CHIP]: ['chip', 'metal', 'metal'], [B.GOLD]: ['gold'], [B.QUAY]: ['quay'], [B.BOOKS]: ['planks', 'books', 'planks'],
};
export const faceTile = (id, face /* 0 top 1 side 2 bottom */) => {
  const f = FACES[id]; if (!f) return 0;
  return tiles[f[Math.min(face, f.length - 1)] ?? f[0]] ?? tiles[f[0]];
};
export const ATLAS = { cols: COLS, rows: 0, tile: TILE };

// Build colour / emissive / roughness atlases with per-tile mipmaps (no bleeding between tiles).
export function buildAtlas(renderer) {
  const n = drawers.length, rows = Math.ceil(n / COLS);
  ATLAS.rows = rows;
  const W = COLS * TILE, H = rows * TILE;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), emi = mk(), rough = mk();
  const gc = col.getContext('2d'), ge = emi.getContext('2d'), gr = rough.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  drawers.forEach((d, i) => {
    const tx = (i % COLS) * TILE, ty = Math.floor(i / COLS) * TILE;
    const t = document.createElement('canvas'); t.width = t.height = TILE;
    const g = t.getContext('2d'); seed = 1000 + i * 77; d.fn(g);
    gc.drawImage(t, tx, ty);
    if (d.emissive === 'self') ge.drawImage(t, tx, ty);
    if (d.emissive === 'dots') {
      const id = g.getImageData(0, 0, TILE, TILE);
      for (let p = 0; p < id.data.length; p += 4) { const r = id.data[p], gg = id.data[p + 1], b = id.data[p + 2]; if (Math.max(r, gg, b) < 150) { id.data[p] = id.data[p + 1] = id.data[p + 2] = 0; } }
      ge.putImageData(id, tx, ty);
    }
    const v = Math.round(d.rough * 255);
    gr.fillStyle = `rgb(${v},${v},${v})`; gr.fillRect(tx, ty, TILE, TILE);
  });
  const tex = (canvas, srgb) => {
    const t = new THREE.Texture(canvas);
    t.mipmaps = mipChain(canvas, rows);
    t.generateMipmaps = false;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), emissiveMap: tex(emi, true), roughnessMap: tex(rough, false) };
}

function mipChain(src, rows) {
  const out = [src];
  let size = TILE;
  while (size > 1) {
    const ns = size / 2;
    const c = document.createElement('canvas'); c.width = COLS * ns; c.height = rows * ns;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const prev = out[out.length - 1];
    for (let r = 0; r < rows; r++) for (let k = 0; k < COLS; k++) g.drawImage(prev, k * size, r * size, size, size, k * ns, r * ns, ns, ns);
    out.push(c); size = ns;
  }
  return out;
}

export const tileUV = (t) => {
  const u0 = (t % COLS) / COLS, v0 = Math.floor(t / COLS) / ATLAS.rows;
  const e = 0.0005;
  return [u0 + e, v0 + e, u0 + 1 / COLS - e, v0 + 1 / ATLAS.rows - e];
};
