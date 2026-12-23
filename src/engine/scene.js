// Renderer, atmosphere, lighting, water, rain, post, landmark props.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { buildAtlas } from './blocks.js';
import { buildChunkGeometry, SX, SZ, CH } from './voxels.js';
import { WATER_Y } from './city.js';

const FOG = new THREE.Color('#141526');

export function createScene(canvas, { low = false, reduced = false } = {}) {
  // low-latency context: desynchronized skips the compositor queue where supported
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', desynchronized: true });
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl || undefined, antialias: false, powerPreference: 'high-performance' });
  const maxDpr = low ? 1.25 : Math.min(window.devicePixelRatio || 1, 2);
  let dpr = Math.min(maxDpr, low ? 1 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // updated once per frame, skipped for the reflection pass

  const scene = new THREE.Scene();
  scene.background = FOG.clone();
  scene.fog = new THREE.FogExp2(FOG, low ? 0.02 : 0.0155);

  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 400);

  // ── sky dome ──────────────────────────────────────────────
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color('#05060f') }, uHorizon: { value: new THREE.Color('#2a2140') }, uGlow: { value: new THREE.Color('#6b3b4a') } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uHorizon, uGlow; varying vec3 vP;
      void main(){
        float h = clamp(vP.y, -0.2, 1.0);
        vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
        c += uGlow * pow(1.0 - abs(h), 10.0) * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  scene.add(sky);

  // stars
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 1500; i++) {
    const v = new THREE.Vector3().randomDirection(); if (v.y < 0.12) v.y = Math.abs(v.y) + 0.12;
    v.normalize().multiplyScalar(280); sp.push(v.x, v.y, v.z);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc9d2ff, size: 1.1, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
  scene.add(stars);

  // moon (sky)
  const moonTex = makeMoonTexture();
  const moonDir = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();
  const skyMoon = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), new THREE.MeshBasicMaterial({ map: moonTex, color: 0xfff6e0, fog: false }));
  skyMoon.position.copy(moonDir).multiplyScalar(250);
  scene.add(skyMoon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: 0x8fa0ff, transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  moonGlow.scale.setScalar(80); moonGlow.position.copy(skyMoon.position);
  scene.add(moonGlow);

  // ── lights ────────────────────────────────────────────────
  scene.add(new THREE.HemisphereLight(0x5869a8, 0x1c1410, 0.55));
  const moon = new THREE.DirectionalLight(0xb8c4ff, 1.1);
  moon.castShadow = true;
  moon.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  const sc = moon.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
  scene.add(moon, moon.target);

  // pool of warm point lights that hop between the nearest street lamps
  const POOL = low ? 4 : 10;
  const pool = [];
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xffc27a, 0, 15, 1.6);
    scene.add(l); pool.push(l);
  }

  // ── voxel material + chunks ───────────────────────────────
  const atlas = buildAtlas(renderer);
  const voxelMat = new THREE.MeshStandardMaterial({
    map: atlas.map, emissiveMap: atlas.emissiveMap, emissive: 0xffffff, emissiveIntensity: 2.4,
    roughnessMap: atlas.roughnessMap, roughness: 1, metalness: 0, vertexColors: true,
  });
  const chunkGroup = new THREE.Group();
  scene.add(chunkGroup);
  const chunkMeshes = new Map();
  function meshChunk(vox, cx, cz) {
    const key = cx + ',' + cz;
    const old = chunkMeshes.get(key);
    if (old) { chunkGroup.remove(old); old.geometry.dispose(); chunkMeshes.delete(key); }
    const geo = buildChunkGeometry(vox, cx, cz);
    if (!geo) return;
    const m = new THREE.Mesh(geo, voxelMat);
    m.castShadow = true; m.receiveShadow = true;
    chunkGroup.add(m); chunkMeshes.set(key, m);
  }
  const chunkList = [];
  for (let cz = 0; cz < SZ / CH; cz++) for (let cx = 0; cx < SX / CH; cx++) chunkList.push([cx, cz]);

  // ── water ─────────────────────────────────────────────────
  let water;
  const waterGeo = new THREE.PlaneGeometry(600, 600);
  if (!low) {
    water = new Reflector(waterGeo, {
      textureWidth: Math.round(innerWidth * dpr * 0.5), textureHeight: Math.round(innerHeight * dpr * 0.5),
      clipBias: 0.003,
      shader: {
        name: 'HarbourWater',
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 } }]),
        vertexShader: /* glsl */`
          uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
          #include <fog_pars_vertex>
          void main(){
            vUv = textureMatrix * vec4(position, 1.0);
            vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
            vec4 mvPosition = viewMatrix * w;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */`
          uniform vec3 color; uniform sampler2D tDiffuse; uniform float uTime; varying vec4 vUv; varying vec3 vW;
          #include <fog_pars_fragment>
          void main(){
            vec2 w = vW.xz;
            vec2 d = vec2(sin(w.y*0.9 + uTime*1.3) + sin(w.x*1.7 - uTime*0.9), cos(w.x*0.8 + uTime*1.1) + sin(w.y*1.9 + uTime*0.7)) * 0.006;
            vec4 uv = vUv; uv.xy += d * uv.w;
            vec3 refl = texture2DProj(tDiffuse, uv).rgb;
            vec3 deep = vec3(0.015, 0.03, 0.05);
            gl_FragColor = vec4(mix(deep, refl, 0.62) + color*0.0, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      },
    });
    water.material.fog = true;
    water.material.uniforms.color.value = new THREE.Color(0x000000);
  } else {
    water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: 0.15, metalness: 0.6 }));
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(SX / 2, WATER_Y, SZ / 2);
  scene.add(water);

  // ── rain ──────────────────────────────────────────────────
  const RAIN = reduced ? 0 : low ? 1200 : 3500;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(RAIN * 6), tip = new Float32Array(RAIN * 2);
  for (let i = 0; i < RAIN; i++) {
    const x = Math.random() * 60, y = Math.random() * 30, z = Math.random() * 60;
    rp.set([x, y, z, x, y, z], i * 6); tip[i * 2 + 1] = 1;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rainGeo.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
  const rainU = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() } };
  const rain = new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({
    uniforms: rainU, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform float uTime; uniform vec3 uCenter; attribute float aTip; varying float vA;
      void main(){
        vec3 p;
        p.x = mod(position.x - uCenter.x, 60.0) + uCenter.x - 30.0 - aTip * 0.06;
        p.z = mod(position.z - uCenter.z, 60.0) + uCenter.z - 30.0;
        p.y = mod(position.y - uTime * 22.0, 30.0) + uCenter.y - 12.0 - aTip * 0.6;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = smoothstep(40.0, 3.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(0.62, 0.7, 0.9, 0.3 * vA); }`,
  }));
  rain.frustumCulled = false;
  if (RAIN) scene.add(rain);

  // ── post ──────────────────────────────────────────────────
  const rt = new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType, samples: low ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.45, 0.82);
  composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float uTime, uFade; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * 0.9;
        c += (h(vUv * 1000.0 + uTime) - 0.5) * 0.018;
        c *= 1.0 - uFade;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  // ── labels & landmark props ───────────────────────────────
  const labels = [];
  function addLabel(text, color, x, y, z) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(text, color), transparent: true, depthWrite: false, fog: true }));
    const ar = s.material.map.image.width / s.material.map.image.height;
    s.scale.set(2.2 * ar, 2.2, 1); s.position.set(x, y, z);
    s.renderOrder = 5;
    scene.add(s); labels.push(s);
    return s;
  }

  const props = { t: 0 };
  function buildProps(anim) {
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.35, metalness: 0.8 });
    // radar dish
    if (anim.radar) {
      const g = new THREE.Group();
      const pts = []; for (let i = 0; i <= 12; i++) { const r = i / 12 * 3.4; pts.push(new THREE.Vector2(r, r * r * 0.12)); }
      const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }));
      dish.rotation.x = -Math.PI / 2.6; dish.position.y = 1.6; dish.castShadow = true;
      const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2), metal); feed.position.set(0, 2.3, 0.7); feed.rotation.x = -0.6;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3ff0ff).multiplyScalar(4) }));
      lamp.position.set(0, 3.1, 1.3);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.6), metal); mast.position.y = 0.8;
      g.add(dish, feed, lamp, mast);
      g.position.set(anim.radar.x, anim.radar.y - 0.5, anim.radar.z);
      scene.add(g); props.radar = g;
    }
    // radio beacon + waves
    if (anim.beacon) {
      const l = new THREE.PointLight(0xff2a2a, 6, 22, 1.5);
      l.position.set(anim.beacon.x, anim.beacon.y + 0.6, anim.beacon.z);
      scene.add(l); props.beacon = l;
      props.waves = [];
      for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a6a).multiplyScalar(3), transparent: true, depthWrite: false }));
        r.rotation.x = Math.PI / 2; r.position.copy(l.position); r.userData.o = i / 3;
        scene.add(r); props.waves.push(r);
      }
    }
    // floating moon over the plaza
    if (anim.moon) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(3.6, 48, 24), new THREE.MeshStandardMaterial({ map: moonTex, emissiveMap: moonTex, emissive: 0xfff2d6, emissiveIntensity: 0.55, roughness: 1 }));
      m.position.set(anim.moon.x, anim.moon.y, anim.moon.z);
      scene.add(m); props.moon = m;
      const ml = new THREE.PointLight(0xdfe6ff, 18, 26, 1.4); ml.position.copy(m.position).add(new THREE.Vector3(0, -4.5, 0));
      scene.add(ml);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex(), color: 0xaab8ff, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.setScalar(16); halo.position.copy(m.position); scene.add(halo);
    }
    // MRI ring
    if (anim.mri) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.42, 20, 64), new THREE.MeshStandardMaterial({ color: 0xf1f3f6, roughness: 0.3, metalness: 0.1 }));
      const glow = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x5ab8ff).multiplyScalar(4) }));
      ring.castShadow = true;
      g.add(ring, glow); g.rotation.y = Math.PI / 2;
      g.position.set(anim.mri.x, anim.mri.y, anim.mri.z);
      scene.add(g); props.mri = glow;
      const l = new THREE.PointLight(0x5ab8ff, 6, 10, 1.5); l.position.copy(g.position); scene.add(l);
    }
    // packets over the server racks
    if (anim.racks) {
      const n = anim.racks.length * 3;
      const pk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7dff9b).multiplyScalar(3) }), n);
      pk.userData.racks = anim.racks; scene.add(pk); props.packets = pk;
      const l = new THREE.PointLight(0x5dff8b, 8, 18, 1.5); const r0 = anim.racks[1]; l.position.set(r0.x + 2, r0.y + 1, (r0.z0 + r0.z1) / 2); scene.add(l);
      const red = new THREE.PointLight(0xff3346, 5, 9, 1.5); red.position.set(145, r0.y + 0.8, 97); scene.add(red); props.failLight = red;
    }
    if (anim.chip) {
      const l = new THREE.PointLight(0x3ff0ff, 10, 16, 1.5); l.position.set(anim.chip.x, anim.chip.y + 1.5, anim.chip.z); scene.add(l); props.chipLight = l;
    }
    // vault door (moves when opened)
    if (anim.vaultDoor) {
      const d = anim.vaultDoor;
      const w = d.x1 - d.x0 + 1, h = d.y1 - d.y0 + 1;
      const door = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.9), new THREE.MeshStandardMaterial({ color: 0x5b636d, roughness: 0.3, metalness: 0.9 }));
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 10, 32), new THREE.MeshStandardMaterial({ color: 0xc9a23a, roughness: 0.3, metalness: 1 }));
      wheel.position.z = 0.5; door.add(wheel);
      door.position.set(d.x0 + w / 2, d.y0 + h / 2, d.z + 0.5);
      door.visible = false; door.castShadow = true;
      scene.add(door); props.door = door; props.doorWheel = wheel;
    }
  }

  // ── per-frame ─────────────────────────────────────────────
  let lamps = [], lampTimer = 0;
  const tmp = new THREE.Vector3(), dummy = new THREE.Object3D();
  function update(dt, focus) {
    props.t += dt;
    const t = props.t;
    // shadow camera follows the player
    moon.position.copy(focus).addScaledVector(moonDir, 120);
    moon.target.position.copy(focus);
    // snap to texel grid to avoid shimmering
    const texel = 68 / moon.shadow.mapSize.x;
    moon.position.x = Math.round(moon.position.x / texel) * texel; moon.position.z = Math.round(moon.position.z / texel) * texel;
    moon.target.position.x = Math.round(moon.target.position.x / texel) * texel; moon.target.position.z = Math.round(moon.target.position.z / texel) * texel;
    sky.position.copy(camera.position); stars.position.copy(camera.position);
    skyMoon.position.copy(moonDir).multiplyScalar(250).add(camera.position); moonGlow.position.copy(skyMoon.position);

    lampTimer -= dt;
    if (lampTimer <= 0 && lamps.length) {
      lampTimer = 0.25;
      const sorted = lamps.map(l => [l, (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2]).sort((a, b) => a[1] - b[1]);
      pool.forEach((p, i) => {
        const s = sorted[i];
        if (!s) { p.intensity = 0; return; }
        p.position.set(s[0].x, s[0].y, s[0].z);
        p.userData.target = s[1] < 45 * 45 ? (s[0].indoor ? 9 : 14) : 0;
      });
    }
    pool.forEach(p => { p.intensity += ((p.userData.target || 0) - p.intensity) * Math.min(1, dt * 4); });

    if (props.radar) props.radar.rotation.y += dt * 0.6;
    if (props.beacon) {
      const on = (t % 1.6) < 0.5;
      props.beacon.intensity = on ? 8 : 0.3;
      props.waves.forEach(w => {
        const k = (t * 0.45 + w.userData.o) % 1;
        w.scale.setScalar(1 + k * 22); w.material.opacity = (1 - k) * 0.55;
      });
    }
    if (props.moon) { props.moon.rotation.y += dt * 0.08; props.moon.position.y += Math.sin(t * 0.6) * dt * 0.2; }
    if (props.mri) props.mri.rotation.z += dt * 3;
    if (props.packets) {
      const racks = props.packets.userData.racks;
      let i = 0;
      racks.forEach((r, ri) => { for (let k = 0; k < 3; k++) {
        const f = ((t * (0.35 + ri * 0.07) + k / 3) % 1);
        dummy.position.set(r.x - 0.5, r.y + 0.3, r.z0 + f * (r.z1 - r.z0));
        dummy.updateMatrix(); props.packets.setMatrixAt(i++, dummy.matrix);
      } });
      props.packets.instanceMatrix.needsUpdate = true;
    }
    if (props.failLight) props.failLight.intensity = 3 + Math.sin(t * 9) * 2.5;
    if (props.chipLight) props.chipLight.intensity = 9 + Math.sin(t * 2) * 3;

    rainU.uTime.value = t;
    rainU.uCenter.value.copy(camera.position);
    if (water.material.uniforms?.uTime) water.material.uniforms.uTime.value = t;
    grade.uniforms.uTime.value = t;
  }

  function render() { renderer.shadowMap.needsUpdate = true; composer.render(); }

  function setDpr(v) {
    dpr = Math.max(0.75, Math.min(maxDpr, v));
    renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr);
    resize();
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    if (water.getRenderTarget) water.getRenderTarget().setSize(Math.round(innerWidth * dpr * 0.5), Math.round(innerHeight * dpr * 0.5));
  }
  addEventListener('resize', resize);

  return {
    renderer, scene, camera, voxelMat, chunkList, meshChunk, update, render, addLabel, labels, buildProps, props,
    setLamps(l) { lamps = l; },
    setFade(f) { grade.uniforms.uFade.value = f; },
    get dpr() { return dpr; }, maxDpr, setDpr,
  };
}

// ── textures ────────────────────────────────────────────────
function radialTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeMoonTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#bdbab2'; g.fillRect(0, 0, 512, 256);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(90,88,84,${0.25 + r() * 0.25})`; g.beginPath(); g.ellipse(r() * 512, 40 + r() * 170, 30 + r() * 60, 20 + r() * 40, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 160; i++) {
    const x = r() * 512, y = r() * 256, rad = 1 + r() * r() * 14;
    g.fillStyle = 'rgba(70,68,64,.45)'; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    g.strokeStyle = 'rgba(235,232,225,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x - 0.6, y - 0.6, rad, 3.6, 5.6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function labelTex(text, color) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '600 44px "Anon", ui-monospace, Menlo, monospace';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  c.width = w; c.height = 76;
  g.font = font;
  g.fillStyle = 'rgba(8,9,16,0.72)';
  g.beginPath(); g.roundRect(2, 2, w - 4, 72, 14); g.fill();
  g.strokeStyle = color; g.lineWidth = 3; g.stroke();
  g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 14;
  g.textBaseline = 'middle'; g.fillText(text, 28, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
