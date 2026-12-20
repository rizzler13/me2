// AURA.EXE — game layer: aura economy, HUD, trophies, zones, quests, boss.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const page = document.body.dataset.page || 'home';
const mobile = matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('aura.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('aura.' + k, JSON.stringify(v)); } catch { } },
};

// ── data ─────────────────────────────────────────────────────────
export const QUESTS = [
  {
    title: 'Saraswati', rarity: 'LEGENDARY', image: '/sarasvg.svg',
    tagline: 'Real-time AI research radar.',
    desc: 'A real-time AI research intelligence radar that tracks, aggregates, and ranks trending computer science papers across academic platforms. Built with an asynchronous Go data ingestion pipeline and vLLM neural summarization.',
    stack: ['TypeScript', 'Go', 'vLLM', 'Redis', 'AWS', 'Docker'],
    stats: { THROUGHPUT: 92, SCALE: 85, AURA: 96 },
    live: 'https://saraswati-eight.vercel.app/', source: 'https://github.com/rizzler13/saraswati',
  },
  {
    title: 'Waypoint', rarity: 'EPIC', image: '/cloudsvg.svg',
    tagline: 'Cloud infra simulator & visualizer.',
    desc: 'Interactive cloud infrastructure simulator and learning platform. Walk through a live-evolving architectural diagram simulating distributed topologies, traffic surges, and failover states.',
    stack: ['Next.js', 'React Flow', 'MDX', 'TailwindCSS'],
    stats: { THROUGHPUT: 70, SCALE: 94, AURA: 84 },
    live: 'https://d30924xgb9fh2u.cloudfront.net/', source: 'https://github.com/rizzler13/waypoint',
  },
  {
    title: 'Vāk', rarity: 'EPIC', image: '/vaksvg.svg',
    tagline: 'Ultra-low latency voice agent.',
    desc: 'An ultra-low latency real-time voice intelligence agent designed to guide structured discussions and keep dialogue focused, featuring streaming acoustic inference over WebSockets.',
    stack: ['Python', 'WebSockets', 'Streaming Audio'],
    stats: { THROUGHPUT: 88, SCALE: 66, AURA: 90 },
    live: 'https://d3bxrzk8mr4zou.cloudfront.net/', source: 'https://github.com/rizzler13/vak',
  },
  {
    title: 'Diffusion on MLX', rarity: 'MYTHIC', image: '/domsvg.svg',
    tagline: 'LLaDA ported to Apple Silicon.',
    desc: 'Port of the LLaDA masked diffusion language model to Apple Silicon unified memory architecture via Apple MLX. Achieves hardware-optimized local generation without PyTorch runtime overhead by exploiting native unified memory bandwidth.',
    stack: ['Python', 'Apple MLX', 'Diffusion Transformers', 'Metal'],
    stats: { THROUGHPUT: 81, SCALE: 72, AURA: 99 },
    live: 'https://github.com/rizzler13/mlx-d', source: 'https://github.com/rizzler13/mlx-d',
  },
  {
    title: 'ASL QC', rarity: 'RARE', image: '/mrisvg.svg',
    tagline: 'QC tooling for ASL MRI data.',
    desc: 'Automated quality control tooling and pipeline analytics for Arterial Spin Labeling (ASL) Magnetic Resonance Imaging data in neurological research.',
    stack: ['Python', 'NumPy', 'Signal Processing'],
    stats: { THROUGHPUT: 64, SCALE: 58, AURA: 80 },
    live: 'https://github.com/rizzler13/asl-qc', source: 'https://github.com/rizzler13/asl-qc',
  },
];

const RANKS = [
  [0, 'NPC'], [60, 'SIDE CHARACTER'], [200, 'MAIN CHARACTER'], [500, 'AURA FARMER'],
  [1000, 'SIGMA'], [2000, 'CRACKED'], [3500, 'RIZZLER'],
];
const MAX_AURA = RANKS[RANKS.length - 1][0];

const TROPHIES = [
  ['first', '✦', 'First Blood', 'Farm your first aura shard'],
  ['combo10', '⚡', 'Combo Breaker', 'Hit a 10x combo'],
  ['combo25', '☄', 'Unstoppable', 'Hit a 25x combo'],
  ['golden', '◆', 'Shiny Hunter', 'Catch a golden shard'],
  ['core', '◎', 'Poke the Core', 'Click the aura core'],
  ['quests', '⚔', 'Completionist', 'Open every quest briefing'],
  ['explorer', '⌖', 'Explorer', 'Discover every zone'],
  ['lore', '✎', 'Lore Keeper', 'Open the lore'],
  ['boss', '☠', 'Boss Slayer', 'Defeat the final boss'],
  ['speed', '⏱', 'Speedrunner', 'Reach the final boss in under 20s'],
  ['grass', '❀', 'Touch Grass', 'Go idle for 30 seconds'],
  ['konami', '⌨', 'Cheat Code', '↑↑↓↓←→←→BA'],
  ['sound', '♪', 'Audiophile', 'Turn the sound on'],
  ['cracked', '♛', 'Ascended', 'Reach max rank'],
];

// ── state ────────────────────────────────────────────────────────
let aura = store.get('aura', 0);
let unlocked = new Set(store.get('trophies', []));
let seenQuests = new Set(store.get('quests', []));
let seenZones = new Set(store.get('zones', []));
let soundOn = store.get('sound', false);
let combo = 0, lastPick = 0, world = null, shownAura = aura;
const startedAt = performance.now();

// ── sound (synthesized, no assets) ───────────────────────────────
const audio = (() => {
  let ctx, master, delay;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.22; master.connect(ctx.destination);
    delay = ctx.createDelay(); delay.delayTime.value = 0.18;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
  }
  function tone(freq, { type = 'triangle', dur = 0.25, vol = 0.5, at = 0, glide = 0 } = {}) {
    if (!soundOn || !ctx) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); g.connect(delay);
    o.start(t); o.stop(t + dur + 0.05);
  }
  const note = (i, base = 523.25) => base * Math.pow(2, SCALE[i % SCALE.length] / 12 + Math.floor(i / SCALE.length));
  return {
    init, resume() { init(); ctx.state === 'suspended' && ctx.resume(); },
    pick(c, golden) { tone(note(Math.min(c, 30)), { vol: 0.35 }); if (golden) tone(note(c + 4) * 2, { type: 'sine', vol: 0.25, at: 0.06 }); },
    core() { tone(110, { type: 'sine', dur: 0.6, vol: 0.7, glide: 0.5 }); tone(880, { type: 'triangle', dur: 0.3, vol: 0.15, glide: 2 }); },
    trophy() { [0, 4, 7, 12].forEach((s, i) => tone(659.25 * Math.pow(2, s / 12), { type: 'square', vol: 0.12, dur: 0.18, at: i * 0.07 })); },
    rank() { [0, 7, 12, 16, 19, 24].forEach((s, i) => tone(261.63 * Math.pow(2, s / 12), { type: 'sawtooth', vol: 0.1, dur: 0.6, at: i * 0.06 })); tone(65, { type: 'sine', dur: 1.2, vol: 0.6, glide: 2 }); },
    hit() { tone(180, { type: 'square', dur: 0.12, vol: 0.25, glide: 0.4 }); },
    click() { tone(1200, { type: 'sine', dur: 0.05, vol: 0.12 }); },
  };
})();

// ── HUD ──────────────────────────────────────────────────────────
const el = {
  val: $('#auraVal'), rank: $('#rankName'), bar: $('#auraBar'), combo: $('#combo'), comboN: $('#comboN'),
  fx: $('#fx'), toasts: $('#toasts'), rankup: $('#rankup'), sound: $('#soundBtn'),
};
const rankIndex = (a) => { let r = 0; RANKS.forEach(([t], i) => { if (a >= t) r = i; }); return r; };
let curRank = rankIndex(aura);

function renderHud() {
  const r = rankIndex(aura);
  const [lo] = RANKS[r], hi = RANKS[r + 1] ? RANKS[r + 1][0] : lo;
  el.rank && (el.rank.textContent = RANKS[r][1]);
  el.bar && (el.bar.style.transform = `scaleX(${hi === lo ? 1 : (aura - lo) / (hi - lo)})`);
  $('#finalAura') && ($('#finalAura').textContent = Math.floor(aura).toLocaleString());
  $('#finalRank') && ($('#finalRank').textContent = RANKS[r][1]);
  world && world.setAura(Math.min(1, aura / MAX_AURA), aura >= MAX_AURA);
  document.body.classList.toggle('ascended', aura >= MAX_AURA);
}
(function tickCounter() {
  if (Math.abs(shownAura - aura) > 0.5) shownAura += (aura - shownAura) * 0.15; else shownAura = aura;
  el.val && (el.val.textContent = Math.round(shownAura).toLocaleString());
  requestAnimationFrame(tickCounter);
})();

function floatText(x, y, text, cls = '') {
  if (!el.fx) return;
  const n = document.createElement('span');
  n.className = 'float ' + cls; n.textContent = text;
  n.style.left = x + 'px'; n.style.top = y + 'px';
  el.fx.appendChild(n);
  setTimeout(() => n.remove(), 1100);
}

function addAura(n, x, y, label) {
  const before = rankIndex(aura);
  aura = Math.round(aura + n);
  store.set('aura', aura);
  if (x != null) floatText(x, y, label || `+${n}`);
  const hud = $('.hud-aura');
  if (hud) { hud.classList.remove('bump'); void hud.offsetWidth; hud.classList.add('bump'); }
  const after = rankIndex(aura);
  renderHud();
  if (after > before) rankUp(after);
}

function rankUp(i) {
  curRank = i;
  audio.rank();
  world && (world.pulse(1.5), world.shake(1));
  if (!el.rankup) return;
  el.rankup.innerHTML = `<span class="ru-kicker">RANK UP</span><span class="ru-name">${RANKS[i][1].split('').map((c, k) => `<i style="--k:${k}">${c === ' ' ? '&nbsp;' : c}</i>`).join('')}</span>`;
  el.rankup.classList.remove('show'); void el.rankup.offsetWidth; el.rankup.classList.add('show');
  document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 500);
  if (i === RANKS.length - 1) trophy('cracked');
}

function toast(icon, title, sub, cls = '') {
  if (!el.toasts) return;
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.innerHTML = `<span class="t-ico">${icon}</span><span class="t-txt"><b>${title}</b><small>${sub}</small></span>`;
  el.toasts.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3800);
}

function trophy(id) {
  if (unlocked.has(id)) return;
  const t = TROPHIES.find(x => x[0] === id); if (!t) return;
  unlocked.add(id); store.set('trophies', [...unlocked]);
  audio.trophy();
  toast(t[1], 'TROPHY · ' + t[2], t[3] + ' · +100 aura', 'trophy');
  addAura(100);
  renderTrophies();
}

function renderTrophies() {
  const g = $('#trophyGrid'); if (!g) return;
  g.innerHTML = TROPHIES.map(([id, ico, name, desc]) => {
    const on = unlocked.has(id);
    return `<li class="${on ? 'on' : ''}"><span>${on ? ico : '🔒'}</span><b>${name}</b><small>${desc}</small></li>`;
  }).join('');
  $('#trophyCount').textContent = `${unlocked.size}/${TROPHIES.length}`;
}

// ── shards & core (called by world) ──────────────────────────────
function onCollect({ x, y, golden }) {
  const now = performance.now();
  combo = now - lastPick < 1100 ? combo + 1 : 1;
  lastPick = now;
  const mult = 1 + Math.floor(combo / 5);
  const gain = (golden ? 50 : 10) * mult;
  addAura(gain, x, y, golden ? `+${gain} ◆` : `+${gain}`);
  audio.pick(combo, golden);
  trophy('first');
  if (golden) trophy('golden');
  if (combo >= 10) trophy('combo10');
  if (combo >= 25) trophy('combo25');
  if (combo >= 2 && el.combo) {
    el.comboN.textContent = `x${combo}`;
    el.combo.classList.remove('pop'); void el.combo.offsetWidth; el.combo.classList.add('pop', 'show');
    el.combo.dataset.tier = mult > 3 ? 3 : mult;
  }
  clearTimeout(onCollect.t);
  onCollect.t = setTimeout(() => el.combo && el.combo.classList.remove('show'), 1200);
}
let coreClicks = 0;
function onCoreHit(x, y) {
  coreClicks++;
  audio.core();
  addAura(3, x, y, coreClicks % 10 === 0 ? 'CRIT +30' : '+3');
  if (coreClicks % 10 === 0) addAura(27);
  trophy('core');
}

// ── boot ─────────────────────────────────────────────────────────
function boot() {
  const bootEl = $('#boot');
  const done = () => {
    document.body.classList.remove('booting');
    bootEl && bootEl.classList.add('gone');
    setTimeout(() => bootEl && bootEl.remove(), 900);
    sessionStorage.setItem('booted', '1');
    setTimeout(() => announceZone(document.querySelector('.zone')), 500);
  };
  if (!bootEl || sessionStorage.getItem('booted') || reduced) { done(); return; }
  const lines = [
    'RIZZLER-OS v13.0  (c) chinmayi',
    '> mounting /dev/aura ............ ok',
    '> compiling shaders ............. ok',
    '> spawning main character ....... ok',
    `> loading save file ............. ${aura ? aura + ' aura' : 'new game'}`,
    '> calibrating rizz .............. 100%',
  ];
  const log = $('#bootLog'), bar = $('#bootBar');
  let i = 0, finished = false;
  const finish = () => { if (finished) return; finished = true; done(); };
  const step = () => {
    if (finished) return;
    if (i < lines.length) {
      log.textContent += lines[i] + '\n';
      bar.style.transform = `scaleX(${(i + 1) / lines.length})`;
      i++; setTimeout(step, 190 + Math.random() * 140);
    } else {
      $('#bootPress').classList.add('show');
      setTimeout(finish, 1600);
    }
  };
  step();
  addEventListener('keydown', finish, { once: true });
  bootEl.addEventListener('pointerdown', finish, { once: true });
}

// ── zones ────────────────────────────────────────────────────────
let currentZone = -1;
function announceZone(sec) {
  if (!sec) return;
  const i = +sec.dataset.zone;
  const b = $('#zoneBanner'); if (!b) return;
  $('#zbKicker').textContent = seenZones.has(i) ? `ZONE 0${i + 1}` : `ZONE 0${i + 1} · DISCOVERED`;
  $('#zbName').textContent = sec.dataset.name;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  if (!seenZones.has(i)) {
    seenZones.add(i); store.set('zones', [...seenZones]);
    if (i > 0) addAura(25, innerWidth / 2, innerHeight * 0.3, '+25 NEW ZONE');
    if (seenZones.size >= 5) trophy('explorer');
  }
  if (i === 4 && performance.now() - startedAt < 20000) trophy('speed');
}
function setupZones() {
  const zones = $$('.zone');
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const i = +e.target.dataset.zone;
      if (i === currentZone) return;
      currentZone = i;
      world && world.setZone(i);
      document.body.dataset.zone = i;
      if (!document.body.classList.contains('booting')) announceZone(e.target);
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  zones.forEach(z => io.observe(z));

  const rio = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), rio.unobserve(e.target))), { threshold: 0.15 });
  $$('.reveal').forEach(r => rio.observe(r));

  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    world && world.setScroll(max > 0 ? scrollY / max : 0);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ── hero name: magnetic letters ──────────────────────────────────
function setupName() {
  const h = $('#heroName'); if (!h) return;
  const txt = h.textContent.trim();
  h.innerHTML = txt.split('').map((c, i) => `<span class="ltr" style="--i:${i}" aria-hidden="true" data-c="${c}">${c}</span>`).join('');
  const letters = $$('.ltr', h);
  if (mobile || reduced) return;
  const state = letters.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  let mx = -9999, my = -9999;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
  (function loop() {
    letters.forEach((l, i) => {
      const r = l.getBoundingClientRect();
      const cx = r.left + r.width / 2 - state[i].x, cy = r.top + r.height / 2 - state[i].y;
      const dx = cx - mx, dy = cy - my, d = Math.hypot(dx, dy);
      let tx = 0, ty = 0;
      if (d < 220) { const f = (1 - d / 220) ** 2 * 46; tx = (dx / d) * f; ty = (dy / d) * f; }
      const s = state[i];
      s.vx += (tx - s.x) * 0.12; s.vy += (ty - s.y) * 0.12;
      s.vx *= 0.78; s.vy *= 0.78; s.x += s.vx; s.y += s.vy;
      l.style.transform = `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) rotate(${(s.vx * 0.6).toFixed(2)}deg)`;
    });
    requestAnimationFrame(loop);
  })();
}

// ── quests ───────────────────────────────────────────────────────
function setupQuests() {
  const grid = $('#questGrid'); if (!grid) return;
  grid.innerHTML = QUESTS.map((q, i) => `
    <button class="quest reveal" data-i="${i}" data-rarity="${q.rarity}" style="--d:${i * 70}ms">
      <span class="q-foil" aria-hidden="true"></span>
      <span class="q-top"><span class="rarity">${q.rarity}</span><span class="q-no">Q-0${i + 1}</span></span>
      <span class="q-art"><img src="${q.image}" alt="" loading="lazy"></span>
      <span class="q-name">${q.title}</span>
      <span class="q-tag">${q.tagline}</span>
      <span class="q-stats">${Object.entries(q.stats).map(([k, v]) => `<span class="qs"><small>${k}</small><i style="--v:${v}%"></i></span>`).join('')}</span>
      <span class="q-cta">${seenQuests.has(i) ? '✓ BRIEFED' : 'VIEW BRIEFING'} →</span>
    </button>`).join('');

  $$('.quest', grid).forEach(card => {
    if (!mobile && !reduced) {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        card.style.setProperty('--rx', `${(0.5 - py) * 16}deg`);
        card.style.setProperty('--ry', `${(px - 0.5) * 20}deg`);
        card.style.setProperty('--mx', `${px * 100}%`);
        card.style.setProperty('--my', `${py * 100}%`);
      });
      card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
    }
    card.addEventListener('pointerenter', () => audio.click());
    card.addEventListener('click', () => openBriefing(+card.dataset.i, card));
  });
}

function openBriefing(i, card) {
  const q = QUESTS[i], d = $('#briefing'); if (!d) return;
  $('#bfImg').src = q.image; $('#bfImg').alt = `${q.title} diagram`;
  $('#bfRarity').textContent = q.rarity; d.dataset.rarity = q.rarity;
  $('#bfNo').textContent = `QUEST 0${i + 1}`;
  $('#bfTitle').textContent = q.title;
  $('#bfDesc').textContent = q.desc;
  $('#bfStats').innerHTML = Object.entries(q.stats).map(([k, v]) => `<div class="bs"><span>${k}</span><i><b style="--v:${v}%"></b></i><em>${v}</em></div>`).join('');
  $('#bfStack').innerHTML = q.stack.map(s => `<span class="slot">${s}</span>`).join('');
  $('#bfLive').href = q.live; $('#bfSource').href = q.source;
  $('#bfLive').textContent = q.live === q.source ? '▶ VIEW REPO' : '▶ PLAY LIVE';
  $('#bfSource').hidden = q.live === q.source;
  d.showModal();
  audio.click();
  if (!seenQuests.has(i)) {
    seenQuests.add(i); store.set('quests', [...seenQuests]);
    const r = card ? card.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
    addAura(50, r.left + r.width / 2, r.top + 20, '+50 QUEST FOUND');
    card && (card.querySelector('.q-cta').textContent = '✓ BRIEFED →');
    if (seenQuests.size >= QUESTS.length) trophy('quests');
  }
}

// ── boss ─────────────────────────────────────────────────────────
function setupBoss() {
  const btn = $('#bossHit'); if (!btn) return;
  let hp = 9999, dead = false;
  const bar = $('#bossHp'), label = $('#bossHpLabel'), sub = $('#bossSub');
  const setHp = (v) => { hp = Math.max(0, v); bar.style.transform = `scaleX(${hp / 9999})`; label.textContent = `HP ${hp} / 9999`; };
  btn.addEventListener('pointerenter', () => { if (!dead) { setHp(hp - 111); audio.hit(); btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); } });
  const hit = () => {
    const email = btn.dataset.email;
    const copied = navigator.clipboard ? navigator.clipboard.writeText(email) : Promise.reject();
    copied.then(() => toast('✉', 'COPIED', email + ' is on your clipboard')).catch(() => { location.href = 'mailto:' + email; });
    if (dead) return;
    dead = true; setHp(0);
    $('.boss-panel').classList.add('ko');
    sub.textContent = 'K.O. — email copied. your move.';
    const r = btn.getBoundingClientRect();
    addAura(250, r.left + r.width / 2, r.top, 'CRITICAL HIT +250');
    world && (world.pulse(2), world.shake(1.4));
    trophy('boss');
  };
  btn.addEventListener('click', hit);
  addEventListener('keydown', e => {
    if ((e.key === 'e' || e.key === 'E') && !e.metaKey && !e.ctrlKey && !e.target.closest('input,textarea') && !$('#pause:not([hidden])') && !$('#briefing[open]')) {
      const r = btn.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) hit();
    }
  });
}

// ── pause menu ───────────────────────────────────────────────────
function setupPause() {
  const p = $('#pause'), b = $('#pauseBtn'); if (!p || !b) return;
  const open = () => { renderTrophies(); p.hidden = false; requestAnimationFrame(() => p.classList.add('open')); b.setAttribute('aria-expanded', 'true'); document.body.classList.add('paused'); audio.click(); };
  const close = () => { p.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); document.body.classList.remove('paused'); setTimeout(() => (p.hidden = true), 250); };
  b.addEventListener('click', () => (p.hidden ? open() : close()));
  $$('[data-close], a', p).forEach(a => a.addEventListener('click', close));
  p.addEventListener('click', e => { if (e.target === p) close(); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || $('#briefing[open]')) return;
    p.hidden ? open() : close();
  });
  const d = $('#briefing');
  if (d) {
    $$('[data-close]', d).forEach(x => x.addEventListener('click', () => d.close()));
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  }
}

// ── sound toggle ─────────────────────────────────────────────────
function setupSound() {
  const b = el.sound; if (!b) return;
  const paint = () => { b.querySelector('span').textContent = soundOn ? 'ON' : 'OFF'; b.setAttribute('aria-pressed', soundOn); b.classList.toggle('on', soundOn); };
  paint();
  b.addEventListener('click', () => {
    soundOn = !soundOn; store.set('sound', soundOn);
    audio.resume(); paint();
    if (soundOn) { audio.pick(4); trophy('sound'); }
  });
  addEventListener('pointerdown', () => soundOn && audio.resume(), { once: true });
}

// ── reticle cursor ───────────────────────────────────────────────
function setupReticle() {
  const r = $('#reticle'); if (!r || mobile) { r && r.remove(); return; }
  document.body.classList.add('has-reticle');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', e => {
    x = e.clientX; y = e.clientY;
    r.classList.toggle('hot', !!e.target.closest('a,button,.quest,dialog'));
  }, { passive: true });
  addEventListener('pointerdown', () => { r.classList.remove('click'); void r.offsetWidth; r.classList.add('click'); });
  document.addEventListener('pointerleave', () => r.classList.add('away'));
  document.addEventListener('pointerenter', () => r.classList.remove('away'));
  (function loop() { rx += (x - rx) * 0.35; ry += (y - ry) * 0.35; r.style.transform = `translate(${rx}px, ${ry}px)`; requestAnimationFrame(loop); })();
}

// ── secrets ──────────────────────────────────────────────────────
function setupSecrets() {
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let k = 0;
  addEventListener('keydown', e => {
    k = (e.key === code[k] || e.key.toLowerCase() === code[k]) ? k + 1 : (e.key === code[0] ? 1 : 0);
    if (k === code.length) {
      k = 0;
      addAura(1337, innerWidth / 2, innerHeight / 2, '+1337 DEV MODE');
      world && (world.pulse(2), world.shake(1.5));
      trophy('konami');
    }
  });
  let idle;
  const reset = () => { clearTimeout(idle); idle = setTimeout(() => trophy('grass'), 30000); };
  ['pointermove', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, reset, { passive: true }));
  reset();
  const lore = $('#loreCard'); lore && lore.addEventListener('click', () => trophy('lore'));
  const rs = $('#resetSave');
  rs && rs.addEventListener('click', () => {
    if (!confirm('Reset your aura and trophies?')) return;
    ['aura', 'trophies', 'quests', 'zones'].forEach(x => localStorage.removeItem('aura.' + x));
    location.reload();
  });
}

// ── world ────────────────────────────────────────────────────────
async function startWorld() {
  const canvas = $('#world'); if (!canvas) return;
  try {
    const gl = canvas.getContext('webgl2');
    if (!gl) throw new Error('no webgl2');
    const { createWorld } = await import('./world.js');
    world = createWorld(canvas, { mobile, reduced });
    world.onCollect(onCollect);
    world.onCoreHit(onCoreHit);
    if (currentZone >= 0) world.setZone(currentZone, true);
    renderHud();
    const max = document.documentElement.scrollHeight - innerHeight;
    world.setScroll(max > 0 ? scrollY / max : 0);
    document.body.classList.add('webgl');
  } catch (err) {
    console.warn('[aura] running without WebGL:', err);
    document.body.classList.add('no-webgl');
  }
}

// ── go ───────────────────────────────────────────────────────────
document.body.classList.toggle('touch', mobile);
renderHud();
setupName();
setupQuests();
setupZones();
setupBoss();
setupPause();
setupSound();
setupReticle();
setupSecrets();
renderTrophies();
startWorld();
if (page === 'home') boot(); else document.body.classList.remove('booting');
