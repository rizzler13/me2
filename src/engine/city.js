// Hand-laid island city. Returns the interesting places so the game can hook into them.
import { B } from './blocks.js';
import { SX, SZ } from './voxels.js';

export const G = 10;            // ground surface block y; you walk at y = G + 1
export const WATER_Y = G - 0.45;

const ROADS = [[38, 42], [78, 82], [116, 120]];   // asphalt bands (same on x and z)
const LAND = { x0: 8, x1: 151, z0: 8, z1: 141 };
const PIER = { x0: 136, x1: 140, z0: 142, z1: 156 };

let s = 4242;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[(rnd() * a.length) | 0];

const isLand = (x, z) =>
  (x >= LAND.x0 && x <= LAND.x1 && z >= LAND.z0 && z <= LAND.z1) ||
  (x >= PIER.x0 && x <= PIER.x1 && z >= PIER.z0 && z <= PIER.z1);
const inRoad = (v) => ROADS.findIndex(([a, b]) => v >= a && v <= b);
const nearRoad = (v) => ROADS.some(([a, b]) => v >= a - 2 && v <= b + 2);

export function buildCity(V) {
  const places = [];
  const lamps = [];
  const cracked = [];
  const animated = {}; // anchors for animated props

  // ── terrain ──────────────────────────────────────────────
  for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
    if (x >= PIER.x0 && x <= PIER.x1 && z > LAND.z1) {
      // pier: planks on posts
      V.set(x, G, z, B.PLANKS);
      if ((x === PIER.x0 || x === PIER.x1) && z % 4 === 0) for (let y = 3; y < G; y++) V.set(x, y, z, B.LOG);
      for (let y = 0; y < 3; y++) V.set(x, y, z, B.SAND);
      continue;
    }
    if (!isLand(x, z)) {
      for (let y = 0; y <= 3 + ((x * 7 + z * 13) % 3 === 0 ? 1 : 0); y++) V.set(x, y, z, y < 3 ? B.STONE : B.SAND);
      continue;
    }
    for (let y = 0; y < G - 2; y++) V.set(x, y, z, B.STONE);
    V.set(x, G - 2, z, B.DIRT); V.set(x, G - 1, z, B.DIRT);
    const edge = x === LAND.x0 || x === LAND.x1 || z === LAND.z0 || z === LAND.z1;
    const rx = inRoad(x), rz = inRoad(z);
    let top = B.SIDEWALK;
    if (edge) top = B.QUAY;
    else if (rx >= 0 || rz >= 0) {
      top = B.ASPHALT;
      const [ax, bx] = rx >= 0 ? ROADS[rx] : [0, 0], [az, bz] = rz >= 0 ? ROADS[rz] : [0, 0];
      const cx = rx >= 0 && x === (ax + bx) / 2, cz = rz >= 0 && z === (az + bz) / 2;
      if (rx >= 0 && rz >= 0) top = B.ASPHALT;
      else if (cx && z % 4 < 2) top = B.ROADLINE;
      else if (cz && x % 4 < 2) top = B.ROADLINE;
      // crosswalks just outside intersections
      if (rx >= 0 && rz < 0 && ROADS.some(([a, b]) => z === a - 1 || z === a - 2 || z === b + 1 || z === b + 2)) top = B.CROSSWALK;
      if (rz >= 0 && rx < 0 && ROADS.some(([a, b]) => x === a - 1 || x === a - 2 || x === b + 1 || x === b + 2)) top = B.CROSSWALK;
    }
    V.set(x, G, z, top);
  }
  // quay curb so you don't stroll straight into the sea (except the pier mouth)
  for (let x = LAND.x0; x <= LAND.x1; x++) for (const z of [LAND.z0, LAND.z1]) if (!(z === LAND.z1 && x >= PIER.x0 && x <= PIER.x1)) V.set(x, G + 1, z, B.QUAY);
  for (let z = LAND.z0; z <= LAND.z1; z++) for (const x of [LAND.x0, LAND.x1]) V.set(x, G + 1, z, B.QUAY);

  // ── helpers ──────────────────────────────────────────────
  const tree = (x, z) => {
    const h = 3 + (rnd() * 2 | 0);
    V.set(x, G, z, B.GRASS);
    for (let y = 1; y <= h; y++) V.set(x, G + y, z, B.LOG);
    for (let dy = h - 1; dy <= h + 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const r = Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - h);
      if (r <= (dy > h ? 2 : 3) && !(dx === 0 && dz === 0 && dy <= h) && rnd() > 0.08) if (!V.get(x + dx, G + dy, z + dz)) V.set(x + dx, G + dy, z + dz, B.LEAVES);
    }
  };
  const grassPatch = (x0, z0, x1, z1) => V.fill(x0, G, z0, x1, G, z1, B.GRASS);

  // generic lit tower
  const tower = (x0, z0, w, d, h, { wall = pick([B.BRICK, B.CONCRETE, B.DARKWALL]), lit = 0.42, cool = false, roofProps = true } = {}) => {
    V.fill(x0, G + 1, z0, x0 + w - 1, G + h, z0 + d - 1, wall);
    for (let y = G + 2; y < G + h; y++) {
      if ((y - G) % 3 === 0) continue; // floor slab
      for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) {
        const onX = x === x0 || x === x0 + w - 1, onZ = z === z0 || z === z0 + d - 1;
        if (!(onX || onZ) || (onX && onZ)) continue;
        const along = onX ? z - z0 : x - x0;
        if (along % 2 === 0) continue;
        const litWin = rnd() < lit;
        V.set(x, y, z, litWin ? (cool ? B.WIN_COOL : B.WIN_LIT) : B.WIN_DARK);
      }
    }
    V.fill(x0, G + h + 1, z0, x0 + w - 1, G + h + 1, z0 + d - 1, B.ROOF);
    for (let x = x0; x < x0 + w; x++) { V.set(x, G + h + 2, z0, wall); V.set(x, G + h + 2, z0 + d - 1, wall); }
    for (let z = z0; z < z0 + d; z++) { V.set(x0, G + h + 2, z, wall); V.set(x0 + w - 1, G + h + 2, z, wall); }
    if (roofProps && w > 4 && d > 4) {
      const ax = x0 + 2 + (rnd() * (w - 4) | 0), az = z0 + 2 + (rnd() * (d - 4) | 0);
      V.fill(ax, G + h + 2, az, ax + 1, G + h + 3, az + 1, B.METAL);
      if (h > 16) { for (let y = G + h + 2; y < G + h + 7; y++) V.set(x0 + 1, y, z0 + 1, B.METAL); V.set(x0 + 1, G + h + 7, z0 + 1, B.BEACON); }
    }
  };

  // fill a lot with a few towers, leaving a sidewalk ring
  const block = (x0, z0, x1, z1, opts = {}) => {
    let x = x0 + 1;
    while (x < x1 - 4) {
      const w = Math.min(6 + (rnd() * 6 | 0), x1 - x - 1);
      let z = z0 + 1;
      while (z < z1 - 4) {
        const d = Math.min(6 + (rnd() * 6 | 0), z1 - z - 1);
        if (w >= 5 && d >= 5 && rnd() > 0.12) tower(x, z, w, d, 9 + (rnd() * 20 | 0), opts);
        else if (w >= 3 && d >= 3) tree(x + (w >> 1), z + (d >> 1));
        z += d + 1 + (rnd() * 2 | 0);
      }
      x += w + 1 + (rnd() * 2 | 0);
    }
  };

  const terminal = (x, z, face, place) => {
    // pedestal + screen. face = direction the screen looks towards ([dx, dz])
    const g0 = place.ground ?? G;
    V.set(x, g0 + 1, z, B.METAL);
    V.set(x, g0 + 2, z, B.SCREEN);
    place.terminal = { x: x + 0.5, y: g0 + 2.5, z: z + 0.5 };
    place.approach = { x: x + face[0] * 2 + 0.5, z: z + face[1] * 2 + 0.5 };
    places.push(place);
  };

  // ── A1 · saraswati: radar station ───────────────────────
  grassPatch(9, 9, 35, 35);
  for (let r = 9; r >= 0; r--) {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (dx * dx + dz * dz <= r * r) {
      const y = G + Math.min(2, Math.floor((9 - r) / 2));
      if (y > G) { V.set(21 + dx, y, 21 + dz, B.GRASS); for (let yy = G; yy < y; yy++) V.set(21 + dx, yy, 21 + dz, B.DIRT); }
    }
  }
  const hill = G + 2;
  V.fill(19, hill + 1, 19, 23, hill + 4, 23, B.DARKWALL);
  V.fill(20, hill + 2, 18, 22, hill + 2, 18, B.WIN_COOL);
  V.fill(19, hill + 5, 19, 23, hill + 5, 23, B.ROOF);
  V.fill(20, hill + 6, 20, 22, hill + 13, 22, B.METAL);
  V.fill(19, hill + 14, 19, 23, hill + 14, 23, B.METAL);
  animated.radar = { x: 21.5, y: hill + 15, z: 21.5 };
  V.fill(24, G + 1, 25, 27, hill + 3, 28, B.CONCRETE);
  V.set(25, hill + 2, 24, B.WIN_LIT); V.set(26, hill + 2, 24, B.WIN_LIT);
  tree(12, 12); tree(31, 12); tree(12, 31); tree(32, 30);
  terminal(21, 15, [0, -1], { id: 'saraswati', kind: 'build', label: 'saraswati // radar station', color: '#3ff0ff', ground: G + 1 });

  // ── B1 · naxxatra: the archive (walk-in) ────────────────
  grassPatch(46, 9, 75, 35);
  const ax0 = 50, az0 = 13, aw = 18, ad = 14, ah = 8;
  V.fill(ax0, G + 1, az0, ax0 + aw - 1, G + ah, az0 + ad - 1, B.BRICK);
  V.fill(ax0 + 1, G + 1, az0 + 1, ax0 + aw - 2, G + ah - 1, az0 + ad - 2, B.AIR);
  V.fill(ax0 + 1, G, az0 + 1, ax0 + aw - 2, G, az0 + ad - 2, B.PLANKS);
  V.fill(ax0 + 7, G + 1, az0 + ad - 1, ax0 + 10, G + 4, az0 + ad - 1, B.AIR);          // doorway (south)
  for (let x = ax0 + 2; x < ax0 + aw - 2; x += 2) if (x % 4 === 2) V.set(x, G + 3, az0, B.WIN_LIT);
  for (let z = az0 + 2; z < az0 + ad - 2; z += 2) { V.set(ax0, G + 3, z, B.WIN_LIT); V.set(ax0 + aw - 1, G + 3, z, B.WIN_LIT); }
  for (let x = ax0 + 2; x <= ax0 + aw - 3; x += 3) if (x < ax0 + 6 || x > ax0 + 11) V.fill(x, G + 1, az0 + 2, x, G + 4, az0 + ad - 4, B.BOOKS);
  V.fill(ax0 + 1, G + 1, az0 + 1, ax0 + aw - 2, G + 3, az0 + 1, B.BOOKS);
  V.set(ax0 + 8, G + ah - 1, az0 + 6, B.LAMP); lamps.push({ x: ax0 + 8.5, y: G + ah - 1.6, z: az0 + 6.5, indoor: true });
  V.fill(ax0, G + ah + 1, az0, ax0 + aw - 1, G + ah + 1, az0 + ad - 1, B.ROOF);
  V.fill(ax0 + 7, G + 5, az0 + ad, ax0 + 10, G + 5, az0 + ad, B.NEON_AMBER);
  cracked.push({ x: ax0 + aw - 1, y: G + 1, z: az0 + ad - 3, note: 0 });
  tree(47, 32); tree(72, 32); tree(47, 11);
  terminal(ax0 + 8, az0 + 8, [0, 1], { id: 'naxxatra', kind: 'intel', label: 'naxxatra // the archive', color: '#ffb340' });

  // ── D1 · vāk: radio tower + studio ──────────────────────
  grassPatch(123, 9, 151, 35);
  const tx = 137, tz = 18, th = 36;
  for (let y = G + 1; y <= G + th; y++) {
    const inset = Math.min(1, Math.floor((y - G) / 18));
    const a = tx - 2 + inset, b = tx + 2 - inset;
    for (const [cx, cz] of [[a, a - tx + tz], [b, a - tx + tz], [a, b - tx + tz], [b, b - tx + tz]]) V.set(cx, y, cz, B.METAL);
    if ((y - G) % 6 === 0) { V.fill(a, y, a - tx + tz, b, y, a - tx + tz, B.METAL); V.fill(a, y, b - tx + tz, b, y, b - tx + tz, B.METAL); V.fill(a, y, a - tx + tz, a, y, b - tx + tz, B.METAL); V.fill(b, y, a - tx + tz, b, y, b - tx + tz, B.METAL); }
  }
  V.set(tx, G + th + 1, tz, B.METAL); V.set(tx, G + th + 2, tz, B.BEACON);
  animated.beacon = { x: tx + 0.5, y: G + th + 2.5, z: tz + 0.5 };
  tower(126, 25, 9, 7, 4, { wall: B.BRICK, lit: 0.9, roofProps: false });
  V.fill(128, G + 5, 32, 132, G + 5, 32, B.NEON_RED); // ON AIR bar
  terminal(130, 34, [0, 1], { id: 'vak', kind: 'build', label: 'vāk // radio tower', color: '#ff4f6a' });
  tree(147, 12); tree(147, 31); tree(125, 12);

  // ── C1, A2, D2, B3, C3, A4 · city blocks ────────────────
  block(85, 8, 113, 35);
  block(8, 45, 35, 75);
  block(123, 45, 151, 75);
  block(45, 85, 75, 109);
  block(85, 85, 113, 109);
  block(8, 119, 35, 141, { wall: B.BRICK });

  // ── C2 · spawn rooftop with an outdoor stair ────────────
  const sx0 = 92, sz0 = 52, sw = 12, sd = 10, sh = 8;
  tower(sx0, sz0, sw, sd, sh, { wall: B.DARKWALL, lit: 0.6, roofProps: false });
  V.fill(sx0, G + sh + 2, sz0, sx0 + sw - 1, G + sh + 2, sz0 + sd - 1, B.AIR);
  for (let x = sx0; x < sx0 + sw; x++) { V.set(x, G + sh + 2, sz0, B.METAL); V.set(x, G + sh + 2, sz0 + sd - 1, B.METAL); }
  for (let z = sz0; z < sz0 + sd; z++) V.set(sx0 + sw - 1, G + sh + 2, z, B.METAL);
  // stairs down the west face, heading south
  V.set(sx0, G + sh + 2, sz0 + 1, B.AIR); V.set(sx0, G + sh + 2, sz0 + 2, B.AIR);
  for (let i = 0; i <= sh; i++) {
    const y = G + sh - i, z = sz0 + 1 + i;
    V.fill(sx0 - 2, G + 1, z, sx0 - 1, y, z, B.CONCRETE);
  }
  const spawn = { x: sx0 + 4.5, y: G + sh + 2.05, z: sz0 + 5.5, yaw: Math.PI / 2 };
  cracked.push({ x: sx0 + sw - 1, y: G + 1, z: sz0 + 4, note: 2 });
  tower(sx0 + 14, 46, 8, 10, 22);
  tower(sx0, 64, 10, 10, 15);
  tower(sx0 + 13, 62, 8, 12, 11);

  // ── B2 · moon plaza (isro) ──────────────────────────────
  const mx = 60, mz = 60;
  for (let dx = -13; dx <= 13; dx++) for (let dz = -13; dz <= 13; dz++) {
    const d = Math.hypot(dx, dz);
    if (d <= 13) V.set(mx + dx, G, mz + dz, d > 12 ? B.QUAY : B.SIDEWALK);
    if (d <= 8) {
      const depth = d < 5 ? 2 : d < 7 ? 1 : 0;
      for (let y = G - depth; y <= G; y++) V.set(mx + dx, y, mz + dz, B.AIR);
      V.set(mx + dx, G - depth, mz + dz, B.MOONROCK);
      if (d > 7.2) V.set(mx + dx, G + 1, mz + dz, B.MOONROCK);
    }
  }
  // rover
  V.fill(mx - 1, G - 1, mz - 1, mx + 2, G - 1, mz, B.METAL);
  V.set(mx - 1, G - 2, mz - 2, B.DARKWALL); V.set(mx + 2, G - 2, mz - 2, B.DARKWALL); V.set(mx - 1, G - 2, mz + 1, B.DARKWALL); V.set(mx + 2, G - 2, mz + 1, B.DARKWALL);
  V.set(mx, G, mz - 1, B.METAL); V.set(mx, G + 1, mz - 1, B.SCREEN);
  animated.moon = { x: mx + 0.5, y: G + 17, z: mz + 0.5 };
  for (const [dx, dz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) tree(mx + dx, mz + dz);
  terminal(mx, mz + 10, [0, 1], { id: 'isro', kind: 'intel', label: 'isro // moon plaza', color: '#cfd6ff' });

  // ── A3 · mlx-d: silicon lab with a chip on the roof ─────
  grassPatch(9, 85, 35, 109);
  const lx0 = 12, lz0 = 88, lw = 20, ld = 16, lh = 7;
  tower(lx0, lz0, lw, ld, lh, { wall: B.PANEL_WHITE, lit: 0.85, cool: true, roofProps: false });
  const cr = G + lh + 2;
  V.fill(lx0 + 3, cr, lz0 + 2, lx0 + lw - 4, cr, lz0 + ld - 3, B.CHIP);
  for (let x = lx0 + 4; x < lx0 + lw - 4; x += 2) { V.set(x, cr, lz0 + 1, B.GOLD); V.set(x, cr, lz0 + ld - 2, B.GOLD); }
  for (let z = lz0 + 3; z < lz0 + ld - 3; z += 2) { V.set(lx0 + 2, cr, z, B.GOLD); V.set(lx0 + lw - 3, cr, z, B.GOLD); }
  V.fill(lx0 + 7, cr + 1, lz0 + 6, lx0 + lw - 8, cr + 1, lz0 + ld - 7, B.NEON_CYAN);
  animated.chip = { x: lx0 + lw / 2, y: cr + 2, z: lz0 + ld / 2 };
  V.fill(lx0 + 8, G + 1, lz0 + ld - 1, lx0 + 11, G + 3, lz0 + ld - 1, B.WIN_COOL);
  terminal(lx0 + 14, lz0 + ld + 3, [0, 1], { id: 'mlxd', kind: 'build', label: 'mlx-d // silicon lab', color: '#3ff0ff' });
  tree(10, 107); tree(33, 107);

  // ── D3 · waypoint: server yard ──────────────────────────
  V.fill(123, G, 85, 151, G, 109, B.CONCRETE);
  for (let x = 124; x <= 150; x++) { V.set(x, G + 1, 86, B.METAL); V.set(x, G + 1, 108, B.METAL); }
  for (let z = 86; z <= 108; z++) { V.set(150, G + 1, z, B.METAL); if (z < 94 || z > 99) V.set(124, G + 1, z, B.METAL); }
  const racks = [];
  for (let r = 0; r < 4; r++) {
    const rx0 = 129 + r * 5;
    V.fill(rx0, G + 1, 89, rx0 + 1, G + 3, 105, B.LED);
    V.fill(rx0, G + 4, 89, rx0 + 1, G + 4, 105, B.METAL);
    racks.push({ x: rx0 + 1, y: G + 5, z0: 89, z1: 105 });
  }
  V.fill(144, G + 4, 96, 145, G + 4, 98, B.NEON_RED); // the failing node
  animated.racks = racks;
  terminal(126, 97, [-1, 0], { id: 'waypoint', kind: 'build', label: 'waypoint // server yard', color: '#7dff9b' });

  // ── B4 · asl qc: scan lab ───────────────────────────────
  const hx0 = 47, hz0 = 129, hw = 26, hd = 12, hh = 10;
  tower(hx0, hz0, hw, hd, hh, { wall: B.PANEL_WHITE, lit: 0.7, cool: true, roofProps: false });
  // red cross on the north face
  const cx = hx0 + 13;
  V.fill(cx - 1, G + 6, hz0 - 1, cx + 1, G + 10, hz0 - 1, B.NEON_RED);
  V.fill(cx - 3, G + 7, hz0 - 1, cx + 3, G + 9, hz0 - 1, B.NEON_RED);
  // open scan pavilion in front
  V.fill(hx0 + 2, G + 5, hz0 - 9, hx0 + 9, G + 5, hz0 - 3, B.PANEL_WHITE);
  for (const [px, pz] of [[hx0 + 2, hz0 - 9], [hx0 + 9, hz0 - 9], [hx0 + 2, hz0 - 3], [hx0 + 9, hz0 - 3]]) V.fill(px, G + 1, pz, px, G + 4, pz, B.PANEL_WHITE);
  V.fill(hx0 + 4, G + 1, hz0 - 6, hx0 + 7, G + 1, hz0 - 6, B.METAL);
  animated.mri = { x: hx0 + 6, y: G + 2.6, z: hz0 - 5.5 };
  terminal(hx0 + 13, hz0 - 5, [0, -1], { id: 'aslqc', kind: 'build', label: 'asl qc // scan lab', color: '#ff6b7d' });

  // ── C4 · docks: warehouses and crates ───────────────────
  tower(86, 121, 12, 10, 6, { wall: B.METAL, lit: 0.2, roofProps: false });
  tower(100, 123, 12, 9, 5, { wall: B.BRICK, lit: 0.2, roofProps: false });
  for (let i = 0; i < 14; i++) {
    const x = 87 + (rnd() * 24 | 0), z = 134 + (rnd() * 6 | 0), h = 1 + (rnd() * 3 | 0);
    if (V.get(x, G + 1, z)) continue;
    for (let y = 1; y <= h; y++) V.set(x, G + y, z, B.CRATE);
  }

  // ── D4 · the vault, dock 13 ─────────────────────────────
  const vx0 = 128, vz0 = 121, vw = 20, vd = 15, vh = 9;
  V.fill(vx0, G + 1, vz0, vx0 + vw - 1, G + vh, vz0 + vd - 1, B.METAL);
  for (let x = vx0; x < vx0 + vw; x += 3) for (let y = G + 1; y <= G + vh; y++) { V.set(x, y, vz0, B.BRICK); V.set(x, y, vz0 + vd - 1, B.BRICK); }
  V.fill(vx0, G + vh + 1, vz0, vx0 + vw - 1, G + vh + 1, vz0 + vd - 1, B.ROOF);
  // hollow vault room
  V.fill(vx0 + 4, G + 1, vz0 + 4, vx0 + 12, G + 5, vz0 + vd - 2, B.AIR);
  V.fill(vx0 + 4, G, vz0 + 4, vx0 + 12, G, vz0 + vd - 2, B.VAULT);
  V.set(vx0 + 8, G + 5, vz0 + 9, B.LAMP);
  V.fill(vx0 + 7, G + 1, vz0 + 10, vx0 + 9, G + 1, vz0 + 10, B.PLANKS); // desk
  V.set(vx0 + 8, G + 2, vz0 + 10, B.SCREEN);
  // the door (south face), blocks removed when it opens
  const door = { x0: vx0 + 6, x1: vx0 + 10, y0: G + 1, y1: G + 5, z: vz0 + vd - 1 };
  V.fill(vx0 + 6, G + 1, vz0 + vd - 1, vx0 + 10, G + 5, vz0 + vd - 1, B.VAULT);
  V.fill(vx0 + 5, G + 6, vz0 + vd, vx0 + 11, G + 6, vz0 + vd, B.NEON_AMBER);
  animated.vaultDoor = door;
  cracked.push({ x: vx0, y: G + 2, z: vz0 + 8, note: 1 });
  terminal(vx0 + 13, vz0 + vd + 1, [0, 1], { id: 'vault', kind: 'vault', label: 'dock 13 // the vault', color: '#ffb340' });
  for (let i = 0; i < 4; i++) V.set(PIER.x0 + (i % 2) * 4, G + 1, PIER.z0 + 4 + i * 3, B.METAL); // bollards

  // ── street lamps ─────────────────────────────────────────
  const lamp = (x, z, dir) => {
    if (V.get(x, G + 1, z)) return;
    for (let y = G + 1; y <= G + 4; y++) V.set(x, y, z, B.METAL);
    const [dx, dz] = dir;
    V.set(x + dx, G + 5, z + dz, B.METAL);
    V.set(x + dx, G + 4, z + dz, B.LAMP);
    lamps.push({ x: x + dx + 0.5, y: G + 3.6, z: z + dz + 0.5 });
  };
  for (const [a, b] of ROADS) {
    for (let t = LAND.x0 + 6; t <= LAND.x1 - 4; t += 11) {
      if (nearRoad(t)) continue;
      lamp(t, a - 2, [0, 1]); lamp(t, b + 2, [0, -1]);
      lamp(a - 2, t, [1, 0]); lamp(b + 2, t, [-1, 0]);
    }
  }

  for (const c of cracked) V.set(c.x, c.y, c.z, B.CRACKED);

  // label heights
  for (const p of places) {
    p.labelY = { saraswati: G + 21, vak: G + 12, mlxd: G + 14, waypoint: G + 9, aslqc: G + 15, isro: G + 7, naxxatra: G + 13, vault: G + 14 }[p.id];
  }
  return { places, lamps, cracked, animated, spawn };
}
