// Voxel storage + chunk mesher with per-vertex ambient occlusion.
import * as THREE from 'three';
import { faceTile, tileUV } from './blocks.js';

export const SX = 160, SY = 56, SZ = 160, CH = 32;

export class Voxels {
  constructor() {
    this.data = new Uint8Array(SX * SY * SZ);
    this.chunks = new Map(); // key -> mesh
    this.dirty = new Set();
  }
  idx(x, y, z) { return (y * SZ + z) * SX + x; }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ; }
  get(x, y, z) { x |= 0; y |= 0; z |= 0; return this.inside(x, y, z) ? this.data[this.idx(x, y, z)] : 0; }
  set(x, y, z, v) {
    x |= 0; y |= 0; z |= 0;
    if (!this.inside(x, y, z)) return;
    this.data[this.idx(x, y, z)] = v;
  }
  solid(x, y, z) { return this.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== 0; }
  fill(x0, y0, z0, x1, y1, z1, v) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, v);
  }
  // highest solid y at column, or -1
  top(x, z) { for (let y = SY - 1; y >= 0; y--) if (this.get(x, y, z)) return y; return -1; }

  markDirtyAround(x, z) {
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const nx = Math.floor((x + dx) / CH), nz = Math.floor((z + dz) / CH);
      this.dirty.add(nx + ',' + nz);
    }
    this.dirty.add(cx + ',' + cz);
  }

  // Raycast through the grid (Amanatides & Woo). Returns {x,y,z,id,dist} or null.
  raycast(origin, dir, maxDist) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = Math.abs(1 / dir.x), tdy = Math.abs(1 / dir.y), tdz = Math.abs(1 / dir.z);
    let tmx = sx > 0 ? (x + 1 - origin.x) * tdx : sx < 0 ? (origin.x - x) * tdx : Infinity;
    let tmy = sy > 0 ? (y + 1 - origin.y) * tdy : sy < 0 ? (origin.y - y) * tdy : Infinity;
    let tmz = sz > 0 ? (z + 1 - origin.z) * tdz : sz < 0 ? (origin.z - z) * tdz : Infinity;
    let t = 0;
    while (t <= maxDist) {
      const id = this.get(x, y, z);
      if (id) return { x, y, z, id, dist: t };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; }
      else { z += sz; t = tmz; tmz += tdz; }
    }
    return null;
  }
}

const AO_CURVE = [0.42, 0.62, 0.8, 1.0];

// Faces: axis a (0=x,1=y,2=z), sign s.
const FACES = [];
for (let a = 0; a < 3; a++) for (const s of [1, -1]) FACES.push({ a, s, u: (a + 1) % 3, v: (a + 2) % 3 });

export function buildChunkGeometry(vox, cx, cz) {
  const pos = [], nor = [], uv = [], col = [], ind = [];
  const x0 = cx * CH, z0 = cz * CH;
  const p = [0, 0, 0], q = [0, 0, 0];
  const g = (a, b, c) => (vox.get(a, b, c) ? 1 : 0);
  for (let y = 0; y < SY; y++) for (let z = z0; z < z0 + CH; z++) for (let x = x0; x < x0 + CH; x++) {
    const id = vox.get(x, y, z); if (!id) continue;
    p[0] = x; p[1] = y; p[2] = z;
    for (const f of FACES) {
      q[0] = x; q[1] = y; q[2] = z; q[f.a] += f.s;
      if (g(q[0], q[1], q[2])) continue;
      const faceKind = f.a === 1 ? (f.s > 0 ? 0 : 2) : 1;
      const [u0, v0, u1, v1] = tileUV(faceTile(id, faceKind));
      const base = pos.length / 3;
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
      if (f.s < 0) corners.reverse();
      const ao = [];
      for (const [cu, cv] of corners) {
        const c = [x, y, z];
        c[f.a] += f.s > 0 ? 1 : 0; c[f.u] += cu; c[f.v] += cv;
        pos.push(c[0], c[1], c[2]);
        const n = [0, 0, 0]; n[f.a] = f.s; nor.push(n[0], n[1], n[2]);
        // AO neighbours, in the layer in front of the face
        const du = cu ? 1 : -1, dv = cv ? 1 : -1;
        const b1 = [q[0], q[1], q[2]]; b1[f.u] += du;
        const b2 = [q[0], q[1], q[2]]; b2[f.v] += dv;
        const b3 = [q[0], q[1], q[2]]; b3[f.u] += du; b3[f.v] += dv;
        const s1 = g(b1[0], b1[1], b1[2]), s2 = g(b2[0], b2[1], b2[2]), s3 = g(b3[0], b3[1], b3[2]);
        const a = s1 && s2 ? 0 : 3 - (s1 + s2 + s3);
        ao.push(a);
        const k = AO_CURVE[a];
        col.push(k, k, k);
        // texture coords: sides use world-up as V
        let tu, tv;
        if (f.a === 1) { tu = c[0] - x; tv = c[2] - z; }
        else if (f.a === 0) { tu = f.s > 0 ? 1 - (c[2] - z) : c[2] - z; tv = 1 - (c[1] - y); }
        else { tu = f.s > 0 ? c[0] - x : 1 - (c[0] - x); tv = 1 - (c[1] - y); }
        uv.push(u0 + tu * (u1 - u0), v0 + tv * (v1 - v0));
      }
      if (ao[0] + ao[2] < ao[1] + ao[3]) ind.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      else ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(ind, 1) : new THREE.Uint16BufferAttribute(ind, 1));
  geo.computeBoundingSphere();
  return geo;
}
