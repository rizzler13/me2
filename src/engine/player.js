// The agent: blocky noir character, voxel collision, 1st/3rd person camera.
import * as THREE from 'three';

const HALF = 0.3, HEIGHT = 1.8, EYE = 1.62;
const WALK = 4.4, RUN = 7.2, JUMP = 8.4, GRAV = 26;

function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.8, metalness: opts.metal ?? 0 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function buildAgent() {
  const root = new THREE.Group();
  const coat = 0x3b3c46, coatDark = 0x2b2c34, skin = 0xc79a7a, hat = 0x16161a;
  // legs pivot at hip
  const mkLeg = (x) => { const g = new THREE.Group(); g.position.set(x, 0.86, 0); const l = box(0.24, 0.8, 0.26, 0x23232a); l.position.y = -0.42; const shoe = box(0.26, 0.1, 0.32, 0x0f0f12, { rough: 0.4 }); shoe.position.set(0, -0.83, 0.03); g.add(l, shoe); return g; };
  const legL = mkLeg(-0.13), legR = mkLeg(0.13);
  const torso = box(0.56, 0.74, 0.32, coat); torso.position.y = 1.22;
  const skirt = box(0.6, 0.42, 0.36, coatDark); skirt.position.y = 0.72; // coat tail
  const collar = box(0.5, 0.12, 0.34, 0xe8e4dc); collar.position.set(0, 1.56, 0.02);
  const belt = box(0.58, 0.07, 0.34, 0x15151a); belt.position.y = 0.95;
  const mkArm = (x) => { const g = new THREE.Group(); g.position.set(x, 1.52, 0); const a = box(0.18, 0.66, 0.22, coat); a.position.y = -0.33; const hand = box(0.16, 0.14, 0.18, skin); hand.position.y = -0.72; g.add(a, hand); return g; };
  const armL = mkArm(-0.38), armR = mkArm(0.38);
  const head = new THREE.Group(); head.position.y = 1.62;
  const face = box(0.4, 0.42, 0.4, skin); face.position.y = 0.21;
  const shades = box(0.42, 0.08, 0.06, 0x050507, { rough: 0.1, metal: 0.6 }); shades.position.set(0, 0.27, 0.21);
  const brim = box(0.66, 0.04, 0.66, hat); brim.position.y = 0.45;
  const crown = box(0.44, 0.2, 0.44, hat); crown.position.y = 0.57;
  const band = box(0.45, 0.05, 0.45, 0x5a1f24); band.position.y = 0.5;
  head.add(face, shades, brim, crown, band);
  root.add(legL, legR, torso, skirt, collar, belt, armL, armR, head);
  return { root, legL, legR, armL, armR, head, torso };
}

export function createPlayer(scene, camera, vox) {
  const agent = buildAgent();
  scene.add(agent.root);
  // soft fill so the agent reads against the night
  const fill = new THREE.PointLight(0xc9d4ff, 4, 6, 1.4);
  fill.position.set(0.5, 2.6, -1.6);
  agent.root.add(fill);

  const pos = new THREE.Vector3(), vel = new THREE.Vector3();
  let yaw = 0, pitch = -0.12, facing = 0, onGround = false, mode = 'third', dist = 4.6, walkT = 0, camY = 0;
  let lastSafe = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  // scratch vectors, reused every frame (no per-frame garbage)
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), pivot = new THREE.Vector3(), back = new THREE.Vector3(), probe = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3();

  const collides = (x, y, z) => {
    for (let ix = Math.floor(x - HALF); ix <= Math.floor(x + HALF - 1e-4); ix++)
      for (let iy = Math.floor(y); iy <= Math.floor(y + HEIGHT - 1e-4); iy++)
        for (let iz = Math.floor(z - HALF); iz <= Math.floor(z + HALF - 1e-4); iz++)
          if (vox.get(ix, iy, iz)) return true;
    return false;
  };

  function moveAxis(axis, d) {
    if (!d) return false;
    const steps = Math.ceil(Math.abs(d) / 0.2);
    const sd = d / steps;
    for (let i = 0; i < steps; i++) {
      const nx = pos.x + (axis === 0 ? sd : 0), ny = pos.y + (axis === 1 ? sd : 0), nz = pos.z + (axis === 2 ? sd : 0);
      if (!collides(nx, ny, nz)) { pos.set(nx, ny, nz); continue; }
      // auto step-up for horizontal moves (one block, like stairs)
      if (axis !== 1 && onGround) {
        const sy = Math.floor(pos.y + 1e-3) + 1 + 1e-4;
        if (sy - pos.y <= 1.05 && !collides(nx, sy, nz) && !collides(pos.x, sy, pos.z)) { pos.set(nx, sy, nz); continue; }
      }
      if (axis === 1) {
        if (sd < 0) { pos.y = Math.floor(ny) + 1 + 1e-4; onGround = true; }
        vel.y = 0;
      }
      return true;
    }
    return false;
  }

  function update(dt, input, frozen) {
    // look
    yaw -= input.lookX; pitch -= input.lookY;
    pitch = Math.max(-1.35, Math.min(mode === 'first' ? 1.4 : 0.9, pitch));
    input.lookX = input.lookY = 0;

    // move
    let mx = 0, mz = 0;
    if (!frozen) { mx = input.right - input.left + input.joyX; mz = input.back - input.fwd + input.joyY; }
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const sp = input.run || len > 0.95 && input.joyRun ? RUN : WALK;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const wx = (mx * cos + mz * sin) * sp, wz = (-mx * sin + mz * cos) * sp;
    const acc = onGround ? 14 : 4;
    vel.x += (wx - vel.x) * Math.min(1, dt * acc);
    vel.z += (wz - vel.z) * Math.min(1, dt * acc);
    if (input.jump && onGround && !frozen) { vel.y = JUMP; onGround = false; }
    input.jump = false;
    vel.y -= GRAV * dt;
    vel.y = Math.max(vel.y, -40);

    // horizontal first, still counting as grounded from last frame (needed for step-up)
    moveAxis(0, vel.x * dt);
    moveAxis(2, vel.z * dt);
    onGround = false;
    moveAxis(1, vel.y * dt);
    if (onGround) lastSafe.copy(pos);

    // facing + animation
    const hs = Math.hypot(vel.x, vel.z);
    if (mode === 'third' && hs > 0.4) {
      const target = Math.atan2(vel.x, vel.z);
      let d = target - facing; d = Math.atan2(Math.sin(d), Math.cos(d));
      facing += d * Math.min(1, dt * 12);
    } else if (mode === 'first') facing = Math.atan2(-sin, -cos);
    walkT += dt * hs * 2.1;
    const swing = Math.sin(walkT) * Math.min(1, hs / WALK) * 0.75;
    agent.legL.rotation.x = swing; agent.legR.rotation.x = -swing;
    agent.armL.rotation.x = -swing * 0.8; agent.armR.rotation.x = swing * 0.8;
    agent.torso.position.y = 1.22 + Math.abs(Math.sin(walkT)) * 0.03 * Math.min(1, hs / WALK);
    agent.head.rotation.x = mode === 'third' ? -pitch * 0.3 : 0;
    agent.root.position.copy(pos);
    agent.root.rotation.y = facing;
    agent.root.visible = mode === 'third';

    // camera
    camY += (pos.y - camY) * Math.min(1, dt * 14);
    eye.set(pos.x, camY + EYE, pos.z);
    dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    if (mode === 'first') {
      camera.position.copy(eye);
      camera.lookAt(look.copy(eye).add(dir));
    } else {
      pivot.set(eye.x + Math.cos(yaw) * 0.55, eye.y + 0.15, eye.z - Math.sin(yaw) * 0.55);
      back.copy(dir).negate();
      // pull the camera in if a wall is in the way
      let d = dist;
      for (let t = 0.3; t <= dist; t += 0.1) {
        probe.copy(pivot).addScaledVector(back, t);
        if (vox.get(Math.floor(probe.x), Math.floor(probe.y), Math.floor(probe.z))) { d = Math.max(0.4, t - 0.3); break; }
      }
      want.copy(pivot).addScaledVector(back, d);
      camPos.lerp(want, camPos.lengthSq() ? Math.min(1, dt * 18) : 1);
      if (camPos.distanceTo(pivot) > d + 0.05) camPos.copy(want);
      camera.position.copy(camPos);
      camera.lookAt(look.copy(pivot).add(dir));
    }
  }

  return {
    agent, pos,
    get yaw() { return yaw; }, get pitch() { return pitch; }, get mode() { return mode; }, get onGround() { return onGround; },
    get lastSafe() { return lastSafe; },
    place(x, y, z, yw = yaw) { pos.set(x, y, z); vel.set(0, 0, 0); yaw = yw; facing = yaw + Math.PI; camY = y; camPos.set(0, 0, 0); lastSafe.copy(pos); },
    toggleView() { mode = mode === 'third' ? 'first' : 'third'; camPos.set(0, 0, 0); return mode; },
    zoom(dz) { dist = Math.max(2.2, Math.min(8, dist + dz)); },
    update,
    eye() { return new THREE.Vector3(pos.x, pos.y + EYE, pos.z); },
  };
}
