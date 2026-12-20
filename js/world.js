// AURA ENGINE — the WebGL world behind the site.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;

// zone palettes: [deep, main, accent]
const PALETTES = [
  ['#2a0b5e', '#8f5bff', '#38e8ff'], // spawn — violet / cyan
  ['#4a0632', '#ff3fbf', '#ffb03a'], // quests — magenta / amber
  ['#3b2600', '#ffc247', '#ff6a3d'], // achievements — gold
  ['#002f38', '#2cf5d0', '#7a8bff'], // lore — teal
  ['#3d0008', '#ff2e4d', '#ff9de2'], // boss — crimson
];
const ASCENDED = ['#2b1f00', '#fff1b8', '#ffffff'];

export function createWorld(canvas, { mobile = false, reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
  let dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x05030a, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05030a, 0.045);
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 0.6, 7.5);

  const pal = PALETTES[0].map(c => new THREE.Color(c));
  const palTarget = pal.map(c => c.clone());
  const timeScale = reduced ? 0.35 : 1;

  // ── core ───────────────────────────────────────────────────────
  const core = new THREE.Group();
  scene.add(core);

  const coreUniforms = {
    uTime: { value: 0 }, uAmp: { value: 0.2 }, uFreq: { value: 1.05 }, uPulse: { value: 0 },
    uPointer: { value: new THREE.Vector3(0, 0, 1) }, uPointerStr: { value: 0 }, uGlow: { value: 0 },
    uColA: { value: pal[0] }, uColB: { value: pal[1] }, uColC: { value: pal[2] },
  };
  const coreMat = new THREE.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: NOISE + /* glsl */`
      uniform float uTime, uAmp, uFreq, uPulse, uPointerStr;
      uniform vec3 uPointer;
      varying vec3 vN; varying vec3 vV; varying float vDisp; varying vec3 vObj;
      float disp(vec3 p){
        vec3 q = p*uFreq;
        float n = snoise(q + vec3(0.0, uTime*0.22, 0.0));
        float n2 = snoise(q*2.4 - vec3(uTime*0.17));
        float d = (n*0.65 + n2*0.28) * uAmp;
        float pb = pow(max(dot(normalize(p), uPointer), 0.0), 5.0) * uPointerStr;
        d += pb*0.32;
        d += uPulse*0.22*snoise(q*3.5 + uTime*2.5);
        return d;
      }
      void main(){
        vec3 p = position;
        vec3 n = normalize(normal);
        vec3 t = normalize(cross(n, abs(n.y) < 0.99 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0)));
        vec3 b = cross(n, t);
        float e = 0.012;
        float d0 = disp(p);
        vec3 p0 = p + n*d0;
        vec3 pa = p + t*e; pa += normalize(pa)*disp(pa);
        vec3 pb = p + b*e; pb += normalize(pb)*disp(pb);
        vec3 nn = normalize(cross(pa - p0, pb - p0));
        vec4 mv = modelViewMatrix * vec4(p0, 1.0);
        vN = normalize(normalMatrix * nn);
        vV = normalize(-mv.xyz);
        vDisp = d0 / (uAmp + 0.0001);
        vObj = p0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColA, uColB, uColC;
      uniform float uTime, uGlow, uPulse;
      varying vec3 vN; varying vec3 vV; varying float vDisp; varying vec3 vObj;
      void main(){
        vec3 N = normalize(vN); vec3 V = normalize(vV);
        float ndv = max(dot(N, V), 0.0);
        float fres = pow(1.0 - ndv, 2.4);
        vec3 irid = 0.5 + 0.5*cos(6.2831*(vec3(0.0,0.33,0.67) + fres*1.1 + vDisp*0.35 + uTime*0.035));
        vec3 col = mix(uColA*0.12, uColB*0.22, smoothstep(-1.0, 1.0, vDisp));
        col += irid * fres * 1.25 * mix(vec3(1.0), uColC, 0.45);
        float band = abs(fract(vDisp*2.2 + vObj.y*0.6 - uTime*0.12) - 0.5);
        float vein = smoothstep(0.045, 0.0, band);
        col += vein * mix(uColB, uColC, 0.5 + 0.5*sin(vObj.x*3.0 + uTime)) * (1.1 + uGlow*2.4 + uPulse*3.0);
        vec3 L = normalize(vec3(0.5, 0.9, 0.7));
        vec3 H = normalize(L + V);
        col += pow(max(dot(N, H), 0.0), 60.0) * 1.4;
        col += uColC * pow(1.0 - ndv, 6.0) * (0.5 + uGlow*0.8);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, mobile ? 28 : 56), coreMat);
  core.add(coreMesh);

  // inner glow sprite
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.35)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: pal[1], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  halo.scale.setScalar(6);
  core.add(halo);

  // ── aura flames ────────────────────────────────────────────────
  const FLAMES = mobile ? 2600 : 7000;
  const flameGeo = new THREE.BufferGeometry();
  const seeds = new Float32Array(FLAMES * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  flameGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAMES * 3), 3));
  flameGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  flameGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
  const flameUniforms = {
    uTime: { value: 0 }, uAura: { value: 0 }, uPR: { value: dpr }, uScale: { value: window.innerHeight * 0.5 },
    uColB: { value: pal[1] }, uColC: { value: pal[2] }, uIntensity: { value: 1 },
  };
  const flames = new THREE.Points(flameGeo, new THREE.ShaderMaterial({
    uniforms: flameUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: NOISE + /* glsl */`
      uniform float uTime, uAura, uPR, uScale;
      attribute vec4 aSeed;
      varying float vLife; varying float vMix;
      void main(){
        float speed = 0.09 + aSeed.w*0.2;
        float life = fract(uTime*speed + aSeed.x);
        float th = aSeed.y*6.2831853; float ph = acos(2.0*aSeed.z - 1.0);
        vec3 dir = vec3(sin(ph)*cos(th), cos(ph), sin(ph)*sin(th));
        float r = 1.25 + life*(0.9 + uAura*2.0);
        vec3 p = dir*r;
        p.y += life*life*(1.6 + uAura*2.6);
        p.xz *= 1.0 - life*0.45;
        p += vec3(snoise(p*0.7 + uTime*0.25), snoise(p*0.7 + 17.0 + uTime*0.25), snoise(p*0.7 + 31.0 - uTime*0.25)) * (0.15 + 0.35*life);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fade = smoothstep(0.0, 0.12, life) * (1.0 - life);
        gl_PointSize = (0.035 + aSeed.w*0.05) * fade * uScale * uPR / -mv.z;
        vLife = life; vMix = aSeed.z;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColB, uColC; uniform float uIntensity;
      varying float vLife; varying float vMix;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 col = mix(uColC, uColB, smoothstep(0.0, 0.6, vLife + vMix*0.3));
        gl_FragColor = vec4(col * a * 1.2 * uIntensity, a);
      }`,
  }));
  core.add(flames);

  // ── halo rings + starfield (shared glow-point shader) ─────────
  function glowPoints(positions, sizes, color, { twinkle = 0, depth = false } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    const u = { uTime: { value: 0 }, uColor: { value: color }, uPR: { value: dpr }, uScale: { value: window.innerHeight * 0.5 }, uTw: { value: twinkle } };
    const m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: depth, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        uniform float uTime, uPR, uScale, uTw; attribute float aSize; varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 1.0 - uTw*0.5*(1.0 + sin(uTime*2.0 + position.x*12.0 + position.y*7.0));
          gl_PointSize = aSize * uScale * uPR / -mv.z * tw;
          vA = tw;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; varying float vA;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor * a * 1.4 * vA, a);
        }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return { pts, u };
  }

  const rings = [];
  [[2.05, 0.35, 0.2, 900], [2.6, -0.5, 1.1, 700], [3.2, 0.15, -0.6, 500]].forEach(([r, tx, tz, n], i) => {
    const pos = new Float32Array(n * 3), sz = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = r + (Math.random() - 0.5) * 0.12;
      pos[k * 3] = Math.cos(a) * rr; pos[k * 3 + 1] = (Math.random() - 0.5) * 0.05; pos[k * 3 + 2] = Math.sin(a) * rr;
      sz[k] = 0.01 + Math.random() * 0.03;
    }
    const gp = glowPoints(pos, sz, i === 1 ? pal[2] : pal[1], { twinkle: 0.6 });
    gp.pts.rotation.set(tx, 0, tz);
    gp.speed = (i % 2 ? -1 : 1) * (0.08 + i * 0.05);
    core.add(gp.pts);
    rings.push(gp);
  });

  const STARS = mobile ? 1200 : 2800;
  const sPos = new Float32Array(STARS * 3), sSz = new Float32Array(STARS);
  for (let i = 0; i < STARS; i++) {
    const r = 30 + Math.random() * 60, a = Math.random() * Math.PI * 2, y = (Math.random() - 0.2) * 50;
    sPos[i * 3] = Math.cos(a) * r; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = Math.sin(a) * r;
    sSz[i] = 0.05 + Math.random() * 0.2;
  }
  const stars = glowPoints(sPos, sSz, new THREE.Color('#cfd6ff'), { twinkle: 0.8 });
  scene.add(stars.pts);

  // ── synth grid floor ──────────────────────────────────────────
  const gridUniforms = { uTime: { value: 0 }, uSpeed: { value: 0.6 }, uCol: { value: pal[1] }, uCol2: { value: pal[2] } };
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(220, 220, 1, 1), new THREE.ShaderMaterial({
    uniforms: gridUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uSpeed; uniform vec3 uCol, uCol2; varying vec3 vW;
      void main(){
        vec2 g = vW.xz * 0.6; g.y += uTime*uSpeed;
        vec2 gr = abs(fract(g - 0.5) - 0.5) / fwidth(g);
        float line = 1.0 - min(min(gr.x, gr.y), 1.0);
        float dist = length(vW.xz);
        float fade = exp(-dist*0.075);
        float pulse = 0.5 + 0.5*sin(dist*0.9 - uTime*2.2);
        vec3 col = mix(uCol, uCol2, pulse) * line * fade * 1.05;
        col += uCol * 0.02 * fade;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = -2.4;
  scene.add(grid);

  // ── aura shards ───────────────────────────────────────────────
  const SHARDS = mobile ? 14 : 26;
  const shardMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), SHARDS);
  shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shardMesh.frustumCulled = false;
  scene.add(shardMesh);
  const shardCol = new THREE.Color();
  const shards = [];
  const randShardPos = (v) => {
    const a = Math.random() * Math.PI * 2, r = 2.3 + Math.random() * 2.6;
    return v.set(Math.cos(a) * r, -1.2 + Math.random() * 3.2, Math.sin(a) * r);
  };
  for (let i = 0; i < SHARDS; i++) {
    shards.push({ base: randShardPos(new THREE.Vector3()), phase: Math.random() * 10, alive: true, scale: 0, respawn: 0, hue: Math.random(), golden: false });
  }
  const dummy = new THREE.Object3D();
  const v3 = new THREE.Vector3();

  // ── burst particles (pooled) ──────────────────────────────────
  const BURST = 600;
  const bGeo = new THREE.BufferGeometry();
  const bStart = new Float32Array(BURST * 3), bVel = new Float32Array(BURST * 3), bBirth = new Float32Array(BURST).fill(-100);
  bGeo.setAttribute('position', new THREE.BufferAttribute(bStart, 3));
  bGeo.setAttribute('aVel', new THREE.BufferAttribute(bVel, 3));
  bGeo.setAttribute('aBirth', new THREE.BufferAttribute(bBirth, 1));
  const burstUniforms = { uTime: { value: 0 }, uPR: { value: dpr }, uScale: { value: window.innerHeight * 0.5 }, uColor: { value: pal[2] } };
  const burst = new THREE.Points(bGeo, new THREE.ShaderMaterial({
    uniforms: burstUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform float uTime, uPR, uScale; attribute vec3 aVel; attribute float aBirth; varying float vA;
      void main(){
        float t = uTime - aBirth;
        float alive = step(0.0, t) * step(t, 1.0);
        vec3 p = position + aVel*(1.0 - exp(-t*3.0))*0.9 + vec3(0.0, -0.6*t*t, 0.0);
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        vA = alive * (1.0 - t);
        gl_PointSize = alive * 0.07 * (1.0 - t) * uScale * uPR / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*vA; gl_FragColor = vec4(uColor*2.2*a, a); }`,
  }));
  burst.frustumCulled = false;
  scene.add(burst);
  let bCursor = 0;
  function spawnBurst(pos, n = 28) {
    for (let k = 0; k < n; k++) {
      const i = bCursor; bCursor = (bCursor + 1) % BURST;
      bStart[i * 3] = pos.x; bStart[i * 3 + 1] = pos.y; bStart[i * 3 + 2] = pos.z;
      v3.randomDirection().multiplyScalar(0.4 + Math.random() * 1.1);
      bVel[i * 3] = v3.x; bVel[i * 3 + 1] = v3.y + 0.4; bVel[i * 3 + 2] = v3.z;
      bBirth[i] = clock.elapsed;
    }
    bGeo.attributes.position.needsUpdate = true;
    bGeo.attributes.aVel.needsUpdate = true;
    bGeo.attributes.aBirth.needsUpdate = true;
  }

  // ── shockwave rings ───────────────────────────────────────────
  const waves = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: pal[2], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.userData.t = 99;
    scene.add(m); waves.push(m);
  }
  let waveCursor = 0;

  // ── post processing ───────────────────────────────────────────
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(dpr);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.7, 0.55, 0.22);
  composer.addPass(bloom);
  const finalPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uCA: { value: 0.0015 }, uRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float uTime, uCA; uniform vec2 uRes; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5;
        float r2 = dot(c, c);
        vec2 off = c * (uCA + r2*uCA*4.0);
        vec3 col;
        col.r = texture2D(tDiffuse, vUv + off).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - off).b;
        col *= 1.0 - r2*1.15;
        col += (hash(vUv*uRes + fract(uTime)*100.0) - 0.5) * 0.035;
        col *= 0.97 + 0.03*sin(vUv.y*uRes.y*1.2);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());

  // ── state & input ─────────────────────────────────────────────
  const clock = { elapsed: 0, last: performance.now() };
  const pointer = { x: -9999, y: -9999, px: -9999, py: -9999, ndc: new THREE.Vector2(), active: 0, down: false };
  let scrollT = 0, scrollP = 0, aura = 0, auraT = 0, ascended = false, pulse = 0, shake = 0, glow = 0;
  let collectCb = () => {}, coreCb = () => {};
  const raycaster = new THREE.Raycaster();
  const tmpCol = new THREE.Color();

  function onMove(x, y) {
    if (pointer.x < -9000) { pointer.px = x; pointer.py = y; }
    pointer.x = x; pointer.y = y;
    pointer.ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    pointer.active = 1.5;
  }
  window.addEventListener('pointermove', e => onMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', e => {
    onMove(e.clientX, e.clientY);
    pointer.px = e.clientX; pointer.py = e.clientY;
    if (e.target.closest('a,button,input,dialog,.panel,.quest,[data-ui]')) return;
    raycaster.setFromCamera(pointer.ndc, camera);
    core.getWorldPosition(v3);
    if (raycaster.ray.distanceToPoint(v3) < 1.45) {
      pulse = 1; glow = 1;
      const w = waves[waveCursor]; waveCursor = (waveCursor + 1) % waves.length;
      w.position.copy(v3); w.userData.t = 0;
      coreCb(e.clientX, e.clientY);
    }
  }, { passive: true });

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(w, h);
    finalPass.uniforms.uRes.value.set(w, h);
    const s = h * 0.5;
    flameUniforms.uScale.value = s; burstUniforms.uScale.value = s; stars.u.uScale.value = s;
    rings.forEach(r => (r.u.uScale.value = s));
  }
  window.addEventListener('resize', resize);

  function setDpr(v) {
    dpr = v;
    renderer.setPixelRatio(v); composer.setPixelRatio(v);
    flameUniforms.uPR.value = v; burstUniforms.uPR.value = v; stars.u.uPR.value = v;
    rings.forEach(r => (r.u.uPR.value = v));
    resize();
  }

  // segment-vs-point distance in px
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    const cx = ax + t * dx - px, cy = ay + t * dy - py;
    return Math.sqrt(cx * cx + cy * cy);
  }

  // ── loop ──────────────────────────────────────────────────────
  let slowFrames = 0, running = true, raf = 0;
  const camTarget = new THREE.Vector3(), lookAt = new THREE.Vector3(), camBase = camera.position.clone();

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!running) return;
    const rawDt = Math.min((now - clock.last) / 1000, 0.1);
    clock.last = now;
    const dt = rawDt * timeScale;
    clock.elapsed += dt;
    const t = clock.elapsed;

    // adaptive resolution
    if (rawDt > 0.026) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 90 && dpr > 0.75) { setDpr(Math.max(0.75, dpr - 0.25)); slowFrames = 0; }

    // smoothing
    scrollP += (scrollT - scrollP) * Math.min(1, rawDt * 3.5);
    aura += (auraT - aura) * Math.min(1, rawDt * 2);
    pulse *= Math.exp(-rawDt * 3);
    glow *= Math.exp(-rawDt * 1.5);
    shake *= Math.exp(-rawDt * 4);
    pointer.active = Math.max(0, pointer.active - rawDt);

    const target = ascended ? ASCENDED : null;
    for (let i = 0; i < 3; i++) {
      if (target) palTarget[i].set(target[i]);
      pal[i].lerp(palTarget[i], Math.min(1, rawDt * 2.2));
    }

    // camera orbit driven by scroll
    const wide = camera.aspect > 1.15;
    const ang = scrollP * Math.PI * 1.35;
    const rad = (wide ? 7.4 : 9.6) + Math.sin(scrollP * Math.PI) * 1.6;
    camTarget.set(Math.sin(ang) * rad, 0.5 + Math.sin(scrollP * Math.PI * 2) * 0.9, Math.cos(ang) * rad);
    camTarget.x += pointer.ndc.x * 0.35; camTarget.y += pointer.ndc.y * 0.25;
    camBase.lerp(camTarget, Math.min(1, rawDt * 4));
    camera.position.copy(camBase);
    if (shake > 0.001 && !reduced) camera.position.add(v3.randomDirection().multiplyScalar(shake * 0.15));
    // hero: push the core off to the right so the name breathes
    const heroShift = wide ? (1 - Math.min(1, scrollP * 7)) : 0;
    lookAt.set(0, 0.15, 0);
    camera.lookAt(lookAt);
    camera.translateX(-2.1 * heroShift);
    if (!wide) camera.translateY(-0.9 * (1 - Math.min(1, scrollP * 7)));

    // core
    core.rotation.y += dt * (0.12 + aura * 0.4);
    core.rotation.x += ((pointer.ndc.y * 0.25) - core.rotation.x) * Math.min(1, rawDt * 2);
    coreUniforms.uTime.value = t;
    coreUniforms.uAmp.value = 0.17 + aura * 0.26;
    coreUniforms.uPulse.value = pulse;
    coreUniforms.uGlow.value = glow + aura * 0.6;
    raycaster.setFromCamera(pointer.ndc, camera);
    core.getWorldPosition(v3);
    const closest = raycaster.ray.closestPointToPoint(v3, new THREE.Vector3());
    const dist = closest.distanceTo(v3);
    const local = core.worldToLocal(closest.clone()).normalize();
    coreUniforms.uPointer.value.lerp(local, Math.min(1, rawDt * 6)).normalize();
    const ps = pointer.active > 0 ? THREE.MathUtils.smoothstep(2.6, 0.8, dist) : 0;
    coreUniforms.uPointerStr.value += (ps - coreUniforms.uPointerStr.value) * Math.min(1, rawDt * 4);
    halo.material.color.copy(pal[1]);
    halo.material.opacity = 0.12 + aura * 0.18 + pulse * 0.3;

    flameUniforms.uTime.value = t;
    flameUniforms.uAura.value = aura;
    flameUniforms.uIntensity.value = 0.65 + aura * 0.9 + pulse;
    rings.forEach((r, i) => { r.pts.rotation.y += dt * r.speed * (1 + aura); r.u.uTime.value = t; r.u.uColor.value.copy(i === 1 ? pal[2] : pal[1]); });
    stars.u.uTime.value = t;
    stars.pts.rotation.y = scrollP * 0.4;
    gridUniforms.uTime.value = t;
    gridUniforms.uSpeed.value = 0.5 + aura * 1.6 + (ascended ? 1.5 : 0);
    burstUniforms.uTime.value = t;
    burstUniforms.uColor.value.copy(pal[2]);

    // waves
    waves.forEach(w => {
      w.userData.t += rawDt;
      const k = w.userData.t;
      if (k > 1.2) { w.material.opacity = 0; return; }
      w.lookAt(camera.position);
      w.scale.setScalar(1.3 + k * 5);
      w.material.opacity = (1 - k / 1.2) * 0.9;
      w.material.color.copy(pal[2]).multiplyScalar(2.5);
    });

    // shards
    const w = window.innerWidth, h = window.innerHeight;
    const canCollect = pointer.active > 0 && pointer.x > -9000;
    const hitR = mobile ? 54 : 42;
    for (let i = 0; i < SHARDS; i++) {
      const s = shards[i];
      if (!s.alive) {
        if (t > s.respawn) { s.alive = true; s.scale = 0; s.golden = Math.random() < 0.08; randShardPos(s.base); }
      } else {
        s.scale += (1 - s.scale) * Math.min(1, rawDt * 5);
      }
      dummy.position.copy(s.base);
      dummy.position.y += Math.sin(t * 1.3 + s.phase) * 0.18;
      dummy.rotation.set(t * 0.8 + s.phase, t * 1.4 + s.phase, 0);
      const sc = s.alive ? s.scale * (s.golden ? 1.6 : 1) * (1 + 0.15 * Math.sin(t * 6 + s.phase)) : 0;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      shardMesh.setMatrixAt(i, dummy.matrix);
      if (s.golden) tmpCol.set('#ffd36e').multiplyScalar(3);
      else tmpCol.copy(pal[2]).lerp(pal[1], s.hue).multiplyScalar(2.2);
      shardMesh.setColorAt(i, tmpCol);

      if (s.alive && canCollect && s.scale > 0.6) {
        v3.copy(dummy.position).project(camera);
        if (v3.z < 1) {
          const sx = (v3.x * 0.5 + 0.5) * w, sy = (-v3.y * 0.5 + 0.5) * h;
          if (segDist(sx, sy, pointer.px, pointer.py, pointer.x, pointer.y) < hitR) {
            s.alive = false; s.respawn = t + 1.5 + Math.random() * 2.5;
            spawnBurst(dummy.position, s.golden ? 60 : 28);
            glow = Math.min(1.5, glow + 0.25);
            collectCb({ x: sx, y: sy, golden: s.golden });
          }
        }
      }
    }
    shardMesh.instanceMatrix.needsUpdate = true;
    if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
    pointer.px = pointer.x; pointer.py = pointer.y;

    bloom.strength = 0.6 + aura * 0.6 + pulse * 0.8 + (ascended ? 0.3 : 0);
    finalPass.uniforms.uTime.value = t;
    finalPass.uniforms.uCA.value = 0.0012 + pulse * 0.006 + shake * 0.01;

    composer.render(rawDt);
  }
  raf = requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    clock.last = performance.now();
  });

  return {
    setScroll(p) { scrollT = p; },
    setZone(i, instant = false) {
      if (!ascended) PALETTES[i % PALETTES.length].forEach((c, k) => { palTarget[k].set(c); if (instant) pal[k].set(c); });
      this._zone = i;
    },
    setAura(level, max) {
      auraT = level;
      if (max !== ascended) { ascended = max; if (!max) this.setZone(this._zone || 0); }
    },
    pulse(k = 1) { pulse = Math.max(pulse, k); glow = Math.max(glow, k); },
    shake(k = 1) { shake = Math.max(shake, k); },
    onCollect(fn) { collectCb = fn; },
    onCoreHit(fn) { coreCb = fn; },
    _zone: 0,
  };
}
