// OPERATION: NIGHTSHIFT — glue: loading, input, interactions, panels, progress.
import * as THREE from 'three';
import { Voxels, SX, SZ, CH } from './engine/voxels.js';
import { B } from './engine/blocks.js';
import { buildCity, G, WATER_Y } from './engine/city.js';
import { createScene } from './engine/scene.js';
import { createPlayer } from './engine/player.js';
import { PUZZLES } from './ui/puzzles.js';
import { BUILDS, INTEL, NOTES, RADIO, SUBJECT, VAULT_CODE } from './data.js';

const $ = (s, r = document) => r.querySelector(s);
const touch = matchMedia('(pointer: coarse)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const low = touch || (navigator.hardwareConcurrency || 8) <= 4;
document.body.classList.toggle('touch-device', touch);

// ── progress ───────────────────────────────────────────────
const SAVE = 'nightshift.v1';
const fresh = () => ({ solved: [], intel: [], notes: [], vault: false });
let state = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(SAVE)) }; } catch { return fresh(); } })();
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch { } };
const hasProgress = () => state.solved.length || state.intel.length || state.notes.length || state.vault;

// ── world ──────────────────────────────────────────────────
const vox = new Voxels();
const city = buildCity(vox);
const S = createScene($('#game'), { low, reduced });
const player = createPlayer(S.scene, S.camera, vox);
S.setLamps(city.lamps);
S.buildProps(city.animated);

const byId = Object.fromEntries([...BUILDS, ...INTEL].map(x => [x.id, x]));
const labels = {};
const labelText = (p) => (isDone(p) ? '✓ ' : '') + p.label;
const isDone = (p) => p.kind === 'build' ? state.solved.includes(p.id) : p.kind === 'intel' ? state.intel.includes(p.id) : state.vault;
function relabel(p) {
  if (labels[p.id]) S.scene.remove(labels[p.id]);
  labels[p.id] = S.addLabel(labelText(p), isDone(p) ? '#7dff9b' : p.color, p.terminal.x, p.labelY, p.terminal.z);
}

// apply saved world changes before meshing
for (const c of city.cracked) if (state.notes.includes(c.note)) vox.set(c.x, c.y, c.z, B.AIR);
const door = city.animated.vaultDoor;
if (state.vault) vox.fill(door.x0, door.y0, door.z, door.x1, door.y1, door.z, B.AIR);

async function load() {
  const bar = $('#loadBar'), txt = $('#loadTxt');
  for (let i = 0; i < S.chunkList.length; i++) {
    const [cx, cz] = S.chunkList[i];
    S.meshChunk(vox, cx, cz);
    bar.style.transform = `scaleX(${(i + 1) / S.chunkList.length})`;
    if (i % 2) await new Promise(r => setTimeout(r));
  }
  await document.fonts.ready.catch(() => { });
  city.places.forEach(relabel);
  txt.textContent = 'city ready.';
  const btn = $('#btnStart');
  btn.disabled = false;
  if (hasProgress()) { btn.textContent = 'continue mission'; $('#btnNew').hidden = false; }
  $('#load').classList.add('done');
}

function remeshAround(x, z) {
  const keys = new Set();
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
    const cx = Math.floor((x + dx) / CH), cz = Math.floor((z + dz) / CH);
    if (cx >= 0 && cz >= 0 && cx < SX / CH && cz < SZ / CH) keys.add(cx + ',' + cz);
  }
  keys.forEach(k => { const [cx, cz] = k.split(',').map(Number); S.meshChunk(vox, cx, cz); });
}

// ── input ──────────────────────────────────────────────────
const input = { fwd: 0, back: 0, left: 0, right: 0, run: false, jump: false, lookX: 0, lookY: 0, joyX: 0, joyY: 0, joyRun: false };
const canvas = $('#game');
let started = false, uiOpen = false, dragging = false, lastActivity = performance.now();
const KEYMAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

addEventListener('keydown', (e) => {
  lastActivity = performance.now();
  if (e.target.closest('input, textarea')) { if (e.key === 'Escape') closePanel(); return; }
  if (e.key === 'Escape' && uiOpen) { closePanel(); return; }
  if (!started) return;
  if (uiOpen) {
    if (e.code === 'KeyM' && panelKind === 'map') closePanel();
    if (e.code === 'KeyN' && panelKind === 'notes') closePanel();
    return;
  }
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = 1; e.preventDefault(); }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.run = true;
  if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
  if (e.code === 'KeyE') { e.preventDefault(); interact(); }
  if (e.code === 'KeyV') toggleView();
  if (e.code === 'KeyM') openMap();
  if (e.code === 'KeyN') openNotes();
});
addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = 0;
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.run = false;
});
addEventListener('blur', () => { for (const k of ['fwd', 'back', 'left', 'right']) input[k] = 0; input.run = false; });

const locked = () => document.pointerLockElement === canvas;
// raw mouse input where supported (no OS acceleration, lower latency)
function grabMouse() {
  if (touch || !canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => canvas.requestPointerLock());
  } catch { canvas.requestPointerLock(); }
}
canvas.addEventListener('mousedown', (e) => {
  if (!started || uiOpen) return;
  if (locked()) { if (e.button === 0) tryBreak(); return; }
  dragging = true; dragMoved = 0;
});
let dragMoved = 0;
addEventListener('mouseup', () => {
  if (dragging && dragMoved < 4 && started && !uiOpen) grabMouse();
  dragging = false;
});
addEventListener('mousemove', (e) => {
  if (!started || uiOpen) return;
  if (locked() || dragging) {
    input.lookX += e.movementX * 0.0022; input.lookY += e.movementY * 0.0022;
    dragMoved += Math.abs(e.movementX) + Math.abs(e.movementY);
    lastActivity = performance.now();
  }
});
canvas.addEventListener('wheel', (e) => { if (started && !uiOpen) { player.zoom(e.deltaY * 0.004); e.preventDefault(); } }, { passive: false });
document.addEventListener('pointerlockchange', () => {
  $('#crosshair').hidden = !locked();
  $('#grab').hidden = locked() || !started || uiOpen || touch;
});

// touch: left stick + drag to look
if (touch) {
  const stick = $('#stick'), knob = $('#stickKnob');
  let stickId = null, lookId = null, lx = 0, ly = 0;
  const stickMove = (t) => {
    const r = stick.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
    const m = Math.hypot(dx, dy), R = r.width / 2;
    if (m > R) { dx *= R / m; dy *= R / m; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.joyX = dx / R; input.joyY = dy / R; input.joyRun = m > R * 0.95;
  };
  stick.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; stickId = t.identifier; stickMove(t); e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) stickMove(t);
      if (t.identifier === lookId) { input.lookX += (t.clientX - lx) * 0.006; input.lookY += (t.clientY - ly) * 0.006; lx = t.clientX; ly = t.clientY; }
    }
  }, { passive: true });
  addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; input.joyX = input.joyY = 0; knob.style.transform = ''; }
      if (t.identifier === lookId) lookId = null;
    }
  });
  canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: true });
  $('#tJump').addEventListener('touchstart', (e) => { input.jump = true; e.preventDefault(); }, { passive: false });
  $('#tUse').addEventListener('click', () => interact());
  $('#tView').addEventListener('click', () => toggleView());
}

document.querySelectorAll('.hud-btns [data-act]').forEach(b => b.addEventListener('click', () => {
  const a = b.dataset.act;
  if (a === 'map') openMap(); if (a === 'notes') openNotes(); if (a === 'view') toggleView();
}));

function toggleView() { const m = player.toggleView(); toast(m === 'first' ? 'first person' : 'third person'); }

// ── radio ──────────────────────────────────────────────────
const radioQ = []; let radioBusy = false;
function radio(line) { radioQ.push(line); if (!radioBusy) nextRadio(); }
function nextRadio() {
  const line = radioQ.shift(); if (!line) { radioBusy = false; return; }
  radioBusy = true;
  const box = $('#radioLines');
  const p = document.createElement('p'); box.append(p);
  while (box.children.length > 3) box.firstChild.remove();
  $('#radio').classList.add('live');
  let i = 0;
  const type = () => {
    p.textContent = line.slice(0, ++i);
    if (i < line.length) setTimeout(type, reduced ? 0 : 16);
    else setTimeout(() => { $('#radio').classList.remove('live'); nextRadio(); }, 1600 + line.length * 18);
  };
  type();
  // old lines fade out
  setTimeout(() => p.classList.add('old'), 14000);
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
}

// ── panels ─────────────────────────────────────────────────
let cleanup = null, panelKind = null;
function openPanel({ kicker, title, body, kind = 'generic', wide = false }) {
  closePanel(true);
  uiOpen = true; panelKind = kind;
  for (const k of ['fwd', 'back', 'left', 'right']) input[k] = 0;
  if (locked()) document.exitPointerLock();
  $('#pKicker').textContent = kicker; $('#pTitle').textContent = title;
  const b = $('#pBody'); b.innerHTML = '';
  if (typeof body === 'string') b.innerHTML = body; else b.append(body);
  $('#panel').className = 'panel ' + (wide ? 'wide ' : '') + 'k-' + kind;
  $('#panelWrap').hidden = false;
  $('#grab').hidden = true;
  requestAnimationFrame(() => $('#panelWrap').classList.add('open'));
  $('#panel').querySelector('[data-close]').focus({ preventScroll: true });
}
function closePanel(silent) {
  if (cleanup) { cleanup(); cleanup = null; }
  if (!uiOpen) return;
  uiOpen = false; panelKind = null;
  $('#panelWrap').classList.remove('open');
  $('#panelWrap').hidden = true;
  if (!silent && started && !touch) $('#grab').hidden = false;
  canvas.focus({ preventScroll: true });
}
$('#panelWrap').addEventListener('click', (e) => { if (e.target.id === 'panelWrap' || e.target.closest('[data-close]')) closePanel(); });

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── interactions ───────────────────────────────────────────
let near = null, firstTerminal = !hasProgress();
function nearestPlace() {
  let best = null, bd = 3.3;
  for (const p of city.places) {
    const d = Math.hypot(p.terminal.x - player.pos.x, p.terminal.z - player.pos.z);
    if (d < bd && Math.abs(p.terminal.y - player.pos.y - 1.5) < 3) { bd = d; best = p; }
  }
  return best;
}
function interact() {
  if (!near || uiOpen) return;
  if (near.kind === 'build') openBuild(near);
  else if (near.kind === 'intel') openIntel(near);
  else openVault();
}

function buildIntelHTML(b) {
  return `<div class="intel">
    <figure class="intel-art"><img src="${b.image}" alt="${esc(b.name)} diagram" loading="lazy"></figure>
    <p class="intel-tag">${esc(b.tagline)}</p>
    <p class="intel-desc">${esc(b.desc)}</p>
    <ul class="stack">${b.stack.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    <p class="intel-links">${b.live ? `<a class="btn btn-main" href="${b.live}" target="_blank" rel="noopener">${b.liveLabel || 'open it live'} ↗</a>` : ''}<a class="btn" href="${b.source}" target="_blank" rel="noopener">source ↗</a></p>
  </div>`;
}

function openBuild(p) {
  const b = byId[p.id];
  if (firstTerminal) { firstTerminal = false; radio(RADIO.firstTerminal); }
  const solved = state.solved.includes(b.id);
  const body = el(`<div class="build-grid">
    ${buildIntelHTML(b)}
    <section class="crack">
      <p class="crack-head">${solved ? '✓ fragment recovered' : '◼ encrypted fragment · letter ' + (b.slot + 1) + ' of 5'}</p>
      <div class="crack-body"></div>
    </section></div>`);
  const cb = body.querySelector('.crack-body');
  const showSolved = () => {
    cb.innerHTML = `<div class="frag"><span class="frag-letter">${VAULT_CODE[b.slot]}</span><p>letter <b>${b.slot + 1}</b> of the vault code.</p></div>
      <p class="trait">notebook: <em>"${esc(b.trait)}"</em></p>`;
  };
  openPanel({ kicker: `${b.place} · build ${b.slot + 1}/5`, title: b.name, body, kind: 'build', wide: true });
  if (solved) showSolved();
  else {
    cleanup = PUZZLES[b.puzzle](cb, () => {
      if (state.solved.includes(b.id)) return;
      state.solved.push(b.id); save();
      relabel(p); updateHud();
      toast(`fragment recovered · letter ${b.slot + 1} = ${VAULT_CODE[b.slot]}`);
      radio(RADIO.fragment(state.solved.length, 5 - state.solved.length));
      body.querySelector('.crack-head').textContent = '✓ fragment recovered';
      setTimeout(() => { const old = cleanup; cleanup = null; old && old(); showSolved(); }, 2200);
    }, () => { });
  }
}

function openIntel(p) {
  const it = byId[p.id];
  const body = el(`<div class="casefile">
    <p class="cf-stamp">case file</p>
    <h3>${esc(it.title)}</h3>
    <p>${esc(it.desc)}</p>
    <p class="trait">notebook: <em>"${esc(it.trait)}"</em></p></div>`);
  openPanel({ kicker: it.place + ' · side intel', title: it.name, body, kind: 'intel' });
  if (!state.intel.includes(it.id)) { state.intel.push(it.id); save(); relabel(p); radio(RADIO.intel); updateHud(); }
}

function openVault() {
  if (state.vault) { openFile(); return; }
  const have = state.solved.length;
  const body = el(`<div class="keypad">
    <p>five letters. what do they do?</p>
    <form class="slots" autocomplete="off">${[0, 1, 2, 3, 4].map(i => `<input maxlength="1" aria-label="letter ${i + 1}" data-i="${i}" placeholder="${state.solved.some(id => byId[id].slot === i) ? '·' : '?'}">`).join('')}</form>
    <p class="kp-hint">${have < 5 ? `you have ${have} of 5 letters. the rest are guarded by the builds. (or you could guess.)` : 'you have all five. type them in order.'}</p>
    <p class="kp-msg" aria-live="polite"></p></div>`);
  openPanel({ kicker: 'dock 13 · vault keypad', title: 'the vault', body, kind: 'vault' });
  if (have < 5) radio(RADIO.vaultLocked(have));
  const inputs = [...body.querySelectorAll('input')];
  setTimeout(() => inputs[0].focus(), 50);
  inputs.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, '');
      if (inp.value && inputs[i + 1]) inputs[i + 1].focus();
      const code = inputs.map(x => x.value).join('');
      if (code.length === 5) {
        if (code === VAULT_CODE) { body.querySelector('.kp-msg').textContent = 'access granted.'; body.classList.add('ok'); setTimeout(() => { closePanel(true); crackVault(); }, 700); }
        else { body.querySelector('.kp-msg').textContent = 'access denied.'; body.classList.add('no'); setTimeout(() => { body.classList.remove('no'); inputs.forEach(x => (x.value = '')); inputs[0].focus(); }, 650); }
      }
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !inp.value && inputs[i - 1]) inputs[i - 1].focus(); });
  });
}

function crackVault() {
  state.vault = true; save();
  vox.fill(door.x0, door.y0, door.z, door.x1, door.y1, door.z, B.AIR);
  remeshAround(door.x0, door.z); remeshAround(door.x1, door.z);
  const d = S.props.door;
  d.visible = true;
  const y0 = d.position.y, t0 = performance.now();
  const anim = () => {
    const k = Math.min(1, (performance.now() - t0) / 2200);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    d.position.y = y0 + e * 5.2; S.props.doorWheel.rotation.z = -e * 6;
    if (k < 1) requestAnimationFrame(anim); else d.visible = false;
  };
  anim();
  radio(RADIO.vaultOpen);
  relabel(city.places.find(p => p.id === 'vault'));
  updateHud();
  setTimeout(openFile, 2600);
}

function openFile() {
  const traits = [
    ...BUILDS.filter(b => state.solved.includes(b.id)).map(b => b.trait),
    ...INTEL.filter(i => state.intel.includes(i.id)).map(i => i.trait),
    ...state.notes.map(n => NOTES[n].replace(/^scrawled note: /, '')),
  ];
  const body = el(`<div class="file">
    <p class="file-role">${esc(SUBJECT.role)}</p>
    <p class="file-bio">${esc(SUBJECT.bio)}</p>
    ${traits.length ? `<h4>what you found out</h4><ul class="file-traits">${traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    <h4>builds</h4>
    <ul class="file-builds">${BUILDS.map(b => `<li><a href="${b.live || b.source}" target="_blank" rel="noopener">${esc(b.name)} ↗</a> <span>${esc(b.tagline)}</span></li>`).join('')}</ul>
    <h4>accepted upstream</h4>
    <p class="file-inline">${SUBJECT.upstream.map(u => `<a href="${u.href}" target="_blank" rel="noopener">${esc(u.label)} ↗</a>`).join(' · ')}</p>
    <h4>record</h4>
    <ul class="file-builds">${INTEL.map(i => `<li><b>${esc(i.title)}</b> <span>${esc(i.desc)}</span></li>`).join('')}</ul>
    <h4>writing</h4>
    <ul class="file-builds">${SUBJECT.writing.map(w => `<li><a href="${w.href}" target="_blank" rel="noopener">${esc(w.title)} ↗</a> <span>${esc(w.date)}</span></li>`).join('')}</ul>
    <h4>make contact</h4>
    <div class="contact">
      <button class="btn btn-main" id="copyMail">${esc(SUBJECT.email)} · copy</button>
      ${SUBJECT.links.map(l => `<a class="btn" href="${l.href}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}
    </div>
    <p class="file-end">file closed. they'll know you were here.</p>
    <p class="file-actions"><button class="btn" data-close>keep exploring</button> <a class="btn btn-ghost" href="/dossier/">plain dossier ↗</a></p>
  </div>`);
  openPanel({ kicker: 'file 13 · declassified', title: SUBJECT.name, body, kind: 'file', wide: true });
  body.querySelector('#copyMail').addEventListener('click', () => {
    navigator.clipboard?.writeText(SUBJECT.email).then(() => toast('email copied'), () => (location.href = 'mailto:' + SUBJECT.email));
  });
}

function openNotes() {
  const done = state.solved.length;
  const rows = city.places.map(p => {
    const d = byId[p.id];
    const name = p.kind === 'vault' ? 'the vault' : d.name;
    const where = p.kind === 'vault' ? 'dock 13' : d.place;
    return `<li class="${isDone(p) ? 'done' : ''}"><span>${isDone(p) ? '✓' : '·'}</span><b>${esc(name)}</b><em>${esc(where)}</em><small>${p.kind === 'build' ? 'build' : p.kind === 'intel' ? 'side intel' : 'final'}</small></li>`;
  }).join('');
  const traits = [
    ...BUILDS.filter(b => state.solved.includes(b.id)).map(b => b.trait),
    ...INTEL.filter(i => state.intel.includes(i.id)).map(i => i.trait),
    ...state.notes.map(n => NOTES[n]),
  ];
  const body = el(`<div class="notes">
    <section><h4>subject</h4>
      <p class="subj">${state.vault ? esc(SUBJECT.name) + ' · ' + esc(SUBJECT.handle) : 'rizzler13 · real name unknown'}</p>
      ${traits.length ? `<ul class="traits">${traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="muted">nothing yet. go read some terminals.</p>'}
    </section>
    <section><h4>vault code</h4><p class="code-big">${[...VAULT_CODE].map((c, i) => state.solved.some(id => byId[id].slot === i) ? c : '_').join(' ')}</p>
      <p class="muted">${done}/5 builds cracked · ${state.intel.length}/2 side intel · ${state.notes.length}/3 hidden notes</p></section>
    <section><h4>locations</h4><ul class="locs">${rows}</ul></section>
  </div>`);
  openPanel({ kicker: 'field notebook', title: 'notes', body, kind: 'notes', wide: true });
}

// ── map ────────────────────────────────────────────────────
const MAPCOL = {
  [B.ASPHALT]: '#2b2c33', [B.ROADLINE]: '#4a4436', [B.CROSSWALK]: '#55565c', [B.SIDEWALK]: '#4b4b52', [B.GRASS]: '#2f4a2a', [B.LEAVES]: '#24401f',
  [B.ROOF]: '#6b6e7d', [B.QUAY]: '#3c3d44', [B.PLANKS]: '#5c4630', [B.MOONROCK]: '#77766f', [B.CONCRETE]: '#55555c', [B.CHIP]: '#111',
  [B.NEON_CYAN]: '#3ff0ff', [B.NEON_RED]: '#ff3346', [B.NEON_PINK]: '#ff4fb8', [B.NEON_AMBER]: '#ffb340', [B.METAL]: '#6a717b', [B.LED]: '#2a4a36',
};
let mapImg = null;
function renderMapImage() {
  const c = document.createElement('canvas'); c.width = SX; c.height = SZ;
  const g = c.getContext('2d'); const img = g.createImageData(SX, SZ);
  for (let z = 0; z < SZ; z++) for (let x = 0; x < SX; x++) {
    const y = vox.top(x, z), id = vox.get(x, y, z);
    let col = y <= 5 ? '#0b1624' : (MAPCOL[id] || '#5a5d68');
    const n = parseInt(col.slice(1), 16), k = (z * SX + x) * 4;
    const light = y > G + 2 ? 1 + Math.min(0.5, (y - G) / 40) : 1;
    img.data[k] = Math.min(255, (n >> 16 & 255) * light); img.data[k + 1] = Math.min(255, (n >> 8 & 255) * light); img.data[k + 2] = Math.min(255, (n & 255) * light); img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}
function openMap() {
  if (uiOpen && panelKind === 'map') { closePanel(); return; }
  mapImg = mapImg || renderMapImage();
  const pct = (v, n) => (v / n * 100).toFixed(2) + '%';
  const body = el(`<div class="map">
    <div class="map-box"><img src="${mapImg}" alt="map of the city">
      ${city.places.map(p => `<button class="pin ${isDone(p) ? 'done' : ''} k-${p.kind}" data-id="${p.id}" style="left:${pct(p.terminal.x, SX)};top:${pct(p.terminal.z, SZ)};--c:${p.color}" title="travel to ${esc(p.label)}"><i></i><span>${esc(p.label.split(' // ')[0])}</span></button>`).join('')}
      <i class="you" style="left:${pct(player.pos.x, SX)};top:${pct(player.pos.z, SZ)};transform:translate(-50%,-50%) rotate(${-player.yaw}rad)"></i>
    </div>
    <p class="muted">click a pin to fast travel. ✓ = done.</p></div>`);
  openPanel({ kicker: 'city map · fast travel', title: 'map', body, kind: 'map' });
  body.querySelectorAll('.pin').forEach(b => b.addEventListener('click', () => {
    const p = city.places.find(x => x.id === b.dataset.id);
    travelTo(p);
  }));
}
function travelTo(p) {
  closePanel(true);
  const fade = $('#fade'); fade.classList.add('on');
  setTimeout(() => {
    const ax = p.approach.x, az = p.approach.z;
    let y = p.terminal.y - 1.5;
    while (vox.solid(ax, y, az) || vox.solid(ax, y + 1, az)) y += 1;
    while (!vox.solid(ax, y - 0.5, az) && y > 1) y -= 1;
    const yaw = Math.atan2(-(p.terminal.x - ax), -(p.terminal.z - az));
    player.place(ax, Math.floor(y) + 0.001, az, yaw);
    fade.classList.remove('on');
  }, 350);
}

// ── breakable bricks ───────────────────────────────────────
const hinted = new Set();
function tryBreak() {
  const dir = new THREE.Vector3(); S.camera.getWorldDirection(dir);
  const hit = vox.raycast(S.camera.position, dir, player.mode === 'first' ? 6 : 12);
  if (!hit || hit.id !== B.CRACKED) return;
  if (player.eye().distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)) > 6) { toast('too far. get closer.'); return; }
  vox.set(hit.x, hit.y, hit.z, B.AIR);
  remeshAround(hit.x, hit.z);
  const c = city.cracked.find(c => c.x === hit.x && c.y === hit.y && c.z === hit.z);
  if (c && !state.notes.includes(c.note)) {
    state.notes.push(c.note); save();
    radio(RADIO.note);
    toast(NOTES[c.note]);
    updateHud();
  }
}

// ── HUD ────────────────────────────────────────────────────
function updateHud() {
  const n = state.solved.length;
  $('#objText').textContent = state.vault ? 'file open · explore freely'
    : n < 5 ? `find the five builds · ${n}/5` : 'get to the vault · dock 13, southeast';
  $('#codeSlots').innerHTML = [...VAULT_CODE].map((c, i) => {
    const got = state.solved.some(id => byId[id].slot === i);
    return `<span class="${got ? 'got' : ''}">${got ? c : ''}</span>`;
  }).join('');
}

// compass
const strip = $('#compassStrip');
const compassItems = [
  ...['N', 'E', 'S', 'W'].map((t, i) => ({ el: Object.assign(document.createElement('b'), { textContent: t }), ang: [0, -Math.PI / 2, Math.PI, Math.PI / 2][i] })),
  ...city.places.map(p => ({ p, el: Object.assign(document.createElement('span'), { textContent: p.label.split(' // ')[0] }) })),
];
compassItems.forEach((c, i) => { if (c.p) { c.el.style.setProperty('--c', c.p.color); if (i % 2) c.el.classList.add('lo'); } strip.append(c.el); });
function updateCompass() {
  const W = strip.clientWidth || 360;
  for (const c of compassItems) {
    let a = c.ang;
    if (c.p) {
      if (isDone(c.p) && c.p.kind !== 'vault') { c.el.style.display = 'none'; continue; }
      if (c.p.kind === 'vault') c.el.style.opacity = state.solved.length < 5 ? 0.45 : 1;
      a = Math.atan2(-(c.p.terminal.x - player.pos.x), -(c.p.terminal.z - player.pos.z));
    }
    let rel = a - player.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const vis = Math.abs(rel) < Math.PI / 2;
    c.el.style.display = vis ? '' : 'none';
    if (vis) c.el.style.transform = `translateX(${(W / 2 - rel / (Math.PI / 2) * W / 2).toFixed(1)}px) translateX(-50%)`;
    if (c.p && vis) {
      const d = Math.hypot(c.p.terminal.x - player.pos.x, c.p.terminal.z - player.pos.z);
      c.el.dataset.d = Math.round(d) + 'm';
    }
  }
}

// ── start ──────────────────────────────────────────────────
function begin(newGame) {
  if (newGame) { state = fresh(); save(); location.reload(); return; }
  started = true;
  $('#start').classList.add('gone');
  setTimeout(() => ($('#start').hidden = true), 700);
  $('#hud').hidden = false;
  $('#touch').hidden = !touch;
  document.body.classList.add('playing');
  updateHud();
  const s = city.spawn;
  player.place(s.x, s.y, s.z, s.yaw);
  grabMouse();
  if (!hasProgress()) RADIO.intro.forEach(l => radio(l));
  else radio(state.vault ? 'welcome back, agent. the file is still open.' : `welcome back. ${state.solved.length} of 5 letters so far.`);
  if (touch) { radio('left thumb to move, drag right side to look.'); player.zoom(1.6); }
  lastActivity = performance.now();
}
$('#btnStart').addEventListener('click', () => begin(false));
$('#btnNew').addEventListener('click', () => { if (confirm('start over? your progress will be wiped.')) begin(true); });

// ── loop ───────────────────────────────────────────────────
let last = performance.now(), idleWarned = false, waterCooldown = 0;
// adaptive resolution: hold the frame rate, spend spare GPU on sharpness
let qT = 0, qN = 0, qSum = 0, qGood = 0, qHold = 0;
function adaptQuality(rawDt) {
  qT += rawDt; qN++; qSum += rawDt; qHold -= rawDt;
  if (qT < 1.5) return;
  const avg = qSum / qN; qT = qN = qSum = 0;
  if (avg > 1 / 48 && S.dpr > 0.75) { S.setDpr(S.dpr - 0.25); qGood = 0; qHold = 12; }
  else if (avg < 1 / 57 && qHold <= 0 && S.dpr < S.maxDpr) { if (++qGood >= 3) { S.setDpr(S.dpr + 0.25); qGood = 0; } }
  else qGood = 0;
}
const focus = new THREE.Vector3();
const orbitC = new THREE.Vector3(80, G + 6, 80);
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (!document.hidden && raw < 0.5) adaptQuality(raw);
  if (started) {
    player.update(dt, input, uiOpen);
    focus.copy(player.pos);
    // water
    waterCooldown -= dt;
    if (player.pos.y < WATER_Y - 0.6 && waterCooldown <= 0) {
      waterCooldown = 2;
      radio(RADIO.water);
      const back = new THREE.Vector3(80 - player.lastSafe.x, 0, 80 - player.lastSafe.z).normalize().multiplyScalar(2.5);
      let x = player.lastSafe.x + back.x, z = player.lastSafe.z + back.z;
      player.place(x, vox.top(Math.floor(x), Math.floor(z)) + 1.001, z);
    }
    // nearest interactable
    near = uiOpen ? null : nearestPlace();
    const pr = $('#prompt');
    if (near) {
      const d = byId[near.id];
      $('#promptText').textContent = near.kind === 'vault' ? (state.vault ? 'read the file' : 'use the vault keypad')
        : near.kind === 'intel' ? `read case file · ${d.name}` : `${isDone(near) ? 're-read' : 'access'} terminal · ${d.name}`;
      pr.hidden = false;
      $('#tUse')?.classList.add('ready');
    } else { pr.hidden = true; $('#tUse')?.classList.remove('ready'); }
    // hint for loose bricks
    for (const c of city.cracked) {
      if (hinted.has(c.note) || state.notes.includes(c.note)) continue;
      if (Math.hypot(c.x + 0.5 - player.pos.x, c.z + 0.5 - player.pos.z) < 4.5) { hinted.add(c.note); radio(touch ? 'that brick looks loose. hidden notes need a mouse, sorry.' : 'that brick looks loose. aim at it and click.'); }
    }
    if (!idleWarned && !uiOpen && now - lastActivity > 45000 && !state.vault) { idleWarned = true; radio(RADIO.idle); }
    updateCompass();
  } else {
    // cinematic orbit behind the start screen
    const t = now / 1000 * (reduced ? 0.01 : 0.035);
    S.camera.position.set(orbitC.x + Math.cos(t) * 62, G + 34, orbitC.z + Math.sin(t) * 62);
    S.camera.lookAt(orbitC);
    focus.copy(orbitC);
    player.agent.root.visible = false;
  }
  S.update(dt, focus);
  S.render();
}

load();
requestAnimationFrame(frame);
