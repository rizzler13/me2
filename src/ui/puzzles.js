// Five small puzzles. Each one is the project it guards, in miniature.
// Signature: (root, solve, fail) => cleanup

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

// ── saraswati: rank by signal across all sources ────────────
function radar(root, solve, fail) {
  const papers = [
    { t: 'sparse expert routing at scale', s: [92, 20, 18] },
    { t: 'masked diffusion for code', s: [64, 71, 69] },
    { t: 'speculative decoding, revisited', s: [30, 88, 22] },
    { t: 'state space models for speech', s: [41, 35, 47] },
    { t: 'tiny recursive reasoners', s: [25, 30, 95] },
    { t: 'retrieval heads in long context', s: [52, 44, 38] },
  ];
  const el = h(`<div class="pz pz-radar">
    <p class="pz-brief">six papers are pinging the radar. lock onto the one <b>rising across all three sources</b>, not the one with a single loud spike.</p>
    <div class="radar-wrap"><canvas width="300" height="300" aria-hidden="true"></canvas>
      <ol class="paper-list">${papers.map((p, i) => `<li><button data-i="${i}"><span class="pt">${p.t}</span>
        <span class="bars"><i style="--v:${p.s[0]}%" title="arXiv"></i><i style="--v:${p.s[1]}%" title="hugging face"></i><i style="--v:${p.s[2]}%" title="github stars/day"></i></span></button></li>`).join('')}</ol></div>
    <p class="pz-legend"><span class="k k1"></span>arXiv mentions <span class="k k2"></span>hugging face trending <span class="k k3"></span>github star velocity</p>
    <p class="pz-msg" aria-live="polite"></p></div>`);
  root.append(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d');
  const blips = papers.map((p, i) => ({ a: i / papers.length * Math.PI * 2 + 0.4, r: 40 + (1 - (p.s[0] + p.s[1] + p.s[2]) / 300) * 100, i }));
  let ang = 0, raf, sel = -1;
  const draw = () => {
    ang += 0.025;
    g.fillStyle = 'rgba(4,14,16,.25)'; g.fillRect(0, 0, 300, 300);
    g.strokeStyle = 'rgba(63,240,255,.18)';
    for (const r of [45, 90, 135]) { g.beginPath(); g.arc(150, 150, r, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(150, 10); g.lineTo(150, 290); g.moveTo(10, 150); g.lineTo(290, 150); g.stroke();
    const grd = g.createConicGradient ? g.createConicGradient(ang - 0.6, 150, 150) : null;
    if (grd) { grd.addColorStop(0, 'rgba(63,240,255,0)'); grd.addColorStop(0.1, 'rgba(63,240,255,.28)'); grd.addColorStop(0.1001, 'rgba(63,240,255,0)'); g.fillStyle = grd; g.beginPath(); g.arc(150, 150, 140, 0, 7); g.fill(); }
    blips.forEach(b => {
      const x = 150 + Math.cos(b.a) * b.r, y = 150 + Math.sin(b.a) * b.r;
      const d = ((ang - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const glow = Math.max(0.25, 1 - d / 2.5);
      g.fillStyle = b.i === sel ? '#ffd36e' : `rgba(63,240,255,${glow})`;
      g.beginPath(); g.arc(x, y, b.i === sel ? 6 : 4, 0, 7); g.fill();
    });
    raf = requestAnimationFrame(draw);
  };
  draw();
  const msg = el.querySelector('.pz-msg');
  el.querySelectorAll('.paper-list button').forEach(b => {
    b.addEventListener('mouseenter', () => (sel = +b.dataset.i));
    b.addEventListener('focus', () => (sel = +b.dataset.i));
    b.addEventListener('click', () => {
      const i = +b.dataset.i;
      if (i === 1) { b.classList.add('ok'); msg.textContent = 'locked. that is how saraswati ranks: consistent signal beats one loud source.'; solve(); }
      else { b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 500); msg.textContent = i === 0 || i === 2 || i === 4 ? 'one loud source. that is hype, not signal.' : 'too quiet everywhere. keep looking.'; fail(); }
    });
  });
  return () => cancelAnimationFrame(raf);
}

// ── vāk: tune the frequency until the voice note is clear ───
function radio(root, solve, fail) {
  const target = 96 + Math.round(Math.random() * 90) / 10; // 96.0 – 105.0
  const message = "reminder: you said you'd ship the demo by friday. aaj thursday hai. you have 2 free hours after lunch, should i block them?";
  const el = h(`<div class="pz pz-radio">
    <p class="pz-brief">a voice note is stuck in the static. tune the dial until it comes through clean.</p>
    <canvas class="wave" width="560" height="90" aria-hidden="true"></canvas>
    <p class="transcript" aria-live="off"></p>
    <label class="dial"><span>FREQ</span><input type="range" min="88" max="108" step="0.1" value="90"><b>90.0 MHz</b></label>
    <p class="pz-msg" aria-live="polite"></p></div>`);
  root.append(el);
  const input = el.querySelector('input'), out = el.querySelector('b'), tr = el.querySelector('.transcript'), msg = el.querySelector('.pz-msg');
  const cv = el.querySelector('canvas'), g = cv.getContext('2d');
  const glyphs = '#%&@*/\\|=+?!░▒▓';
  let raf, lockT = 0, done = false, t = 0;
  const loop = () => {
    t += 0.05;
    const f = +input.value, d = Math.abs(f - target), clarity = Math.max(0, 1 - d / 4);
    out.textContent = f.toFixed(1) + ' MHz';
    tr.textContent = message.split('').map(c => (c === ' ' || Math.random() < clarity ** 1.6) ? c : glyphs[Math.random() * glyphs.length | 0]).join('');
    g.clearRect(0, 0, 560, 90); g.strokeStyle = clarity > 0.96 ? '#7dff9b' : '#ff6b7d'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x < 560; x += 2) {
      const voice = Math.sin(x * 0.05 + t * 3) * Math.sin(x * 0.011 + t) * 26 * clarity;
      const noise = (Math.random() - 0.5) * 60 * (1 - clarity);
      g.lineTo(x, 45 + voice + noise);
    }
    g.stroke();
    if (!done && d <= 0.15) {
      lockT += 1 / 60;
      msg.textContent = 'holding…';
      if (lockT > 0.7) { done = true; tr.textContent = message; tr.classList.add('clear'); msg.textContent = 'clean. that is vāk: catches what you committed to and plans it into real time, in english, hindi, or both.'; solve(); }
    } else if (!done) { lockT = 0; msg.textContent = d < 1 ? 'close…' : ''; }
    if (!done) raf = requestAnimationFrame(loop);
  };
  loop();
  input.focus();
  return () => cancelAnimationFrame(raf);
}

// ── mlx-d: unmask a sentence, most-confident token first ────
function diffusion(root, solve, fail) {
  const words = ['models', 'handle', 'language.', 'code', 'handles', 'time.'];
  const order = [4, 0, 2, 5, 1, 3];
  const options = {
    0: ['models', 'agents', 'humans'], 1: ['handle', 'ignore', 'forget'], 2: ['language.', 'latency.', 'nothing.'],
    3: ['code', 'models', 'nobody'], 4: ['handles', 'wastes', 'fears'], 5: ['time.', 'tokens.', 'memes.'],
  };
  const conf = { 4: 0.91, 0: 0.86, 2: 0.79, 5: 0.74, 1: 0.68, 3: 0.61 };
  const el = h(`<div class="pz pz-diff">
    <p class="pz-brief">a masked diffusion model is denoising a sentence. it does not go left to right: the <b>most confident</b> position unmasks first. pick the token for the highlighted slot.</p>
    <div class="tokens">${words.map((_, i) => `<span class="tok" data-i="${i}">[mask]</span>`).join('')}</div>
    <p class="step"></p><div class="cands"></div>
    <p class="pz-msg" aria-live="polite"></p></div>`);
  root.append(el);
  const toks = [...el.querySelectorAll('.tok')], cands = el.querySelector('.cands'), step = el.querySelector('.step'), msg = el.querySelector('.pz-msg');
  let k = 0;
  const render = () => {
    toks.forEach(t => t.classList.remove('cur'));
    if (k >= order.length) { step.textContent = 'step 6/6 · fully denoised'; cands.innerHTML = ''; msg.textContent = 'that is mlx-d: llada on apple silicon. no left-to-right, no kv cache.'; solve(); return; }
    const i = order[k];
    toks[i].classList.add('cur');
    step.textContent = `step ${k + 1}/6 · slot ${i + 1} · confidence ${conf[i].toFixed(2)}`;
    const opts = [...options[i]].sort(() => Math.random() - 0.5);
    cands.innerHTML = opts.map(o => `<button>${o}</button>`).join('');
    cands.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      if (b.textContent === words[i]) { toks[i].textContent = words[i]; toks[i].classList.add('done'); k++; msg.textContent = ''; render(); }
      else { msg.textContent = 'low confidence. remasked. (hint: it reads like a motto.)'; toks[i].classList.add('bad'); setTimeout(() => toks[i].classList.remove('bad'), 400); fail(); }
    }));
    cands.querySelector('button').focus();
  };
  render();
  return () => {};
}

// ── waypoint: fail over without dropping traffic ────────────
function failover(root, solve, fail) {
  const LOAD = 300;
  const nodes = [
    { id: 'api-1', cap: 120, bad: false, on: true },
    { id: 'api-2', cap: 120, bad: true, on: true },
    { id: 'api-3', cap: 120, bad: false, on: true },
    { id: 'standby-4', cap: 120, bad: false, on: false },
  ];
  const el = h(`<div class="pz pz-fail">
    <p class="pz-brief">traffic surge: <b>${LOAD} rps</b>. one node is failing and eating requests. fix the load balancer pool so nothing gets dropped. click nodes to add or drain them.</p>
    <div class="topo"><div class="lb">load balancer<br><small>${LOAD} rps in</small></div><div class="pool"></div></div>
    <div class="meter"><i></i><span></span></div>
    <p class="pz-msg" aria-live="polite"></p></div>`);
  root.append(el);
  const pool = el.querySelector('.pool'), bar = el.querySelector('.meter i'), lab = el.querySelector('.meter span'), msg = el.querySelector('.pz-msg');
  let done = false;
  const render = () => {
    pool.innerHTML = nodes.map((n, i) => `<button class="node ${n.on ? 'on' : 'off'} ${n.bad ? 'bad' : ''}" data-i="${i}">
      <b>${n.id}</b><small>${n.bad ? 'erroring · 40% 5xx' : n.on ? 'healthy' : 'standby (drained)'}</small><small>${n.cap} rps</small></button>`).join('');
    const live = nodes.filter(n => n.on), badOn = live.some(n => n.bad);
    const share = LOAD / Math.max(1, live.length);
    const served = live.reduce((a, n) => a + Math.min(n.cap, share) * (n.bad ? 0.6 : 1), 0);
    const dropped = Math.round(LOAD - served);
    bar.style.width = Math.min(100, served / LOAD * 100) + '%';
    bar.className = dropped ? 'warn' : 'ok';
    lab.textContent = dropped ? `${dropped} rps dropped` : 'all traffic served';
    pool.querySelectorAll('.node').forEach(b => b.addEventListener('click', () => { if (done) return; const n = nodes[+b.dataset.i]; n.on = !n.on; render(); }));
    if (!dropped && !badOn && !done) { done = true; msg.textContent = 'failover clean. that is waypoint: simulate the surge, watch it fail, learn why.'; solve(); }
    else if (!done && !nodes.some(n => n.on)) { msg.textContent = 'you drained everything. bold.'; fail(); }
  };
  render();
  return () => {};
}

// ── asl qc: flag the slice that fails quality control ───────
function scan(root, solve, fail) {
  const bad = Math.random() * 9 | 0;
  const el = h(`<div class="pz pz-scan">
    <p class="pz-brief">nine perfusion slices from the scanner. one has a <b>motion artifact</b> and would poison the study. flag it.</p>
    <div class="slices">${Array.from({ length: 9 }, (_, i) => `<button data-i="${i}" aria-label="slice ${i + 1}"><canvas width="120" height="120"></canvas><span>${String(i + 1).padStart(2, '0')}</span></button>`).join('')}</div>
    <p class="pz-msg" aria-live="polite"></p></div>`);
  root.append(el);
  const msg = el.querySelector('.pz-msg');
  el.querySelectorAll('.slices button').forEach((b, i) => {
    drawSlice(b.querySelector('canvas'), i, i === bad);
    b.addEventListener('click', () => {
      if (i === bad) { b.classList.add('ok'); msg.textContent = 'flagged. that is asl qc: catch the bad scans before they reach the analysis.'; solve(); }
      else { b.classList.add('no'); msg.textContent = 'that one is clean. look for ghosting and banding.'; fail(); }
    });
  });
  return () => {};
}
function drawSlice(cv, seed, artifact) {
  const g = cv.getContext('2d'); const W = 120;
  let s = seed * 97 + 13; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  const img = g.createImageData(W, W);
  const scale = 0.85 + seed * 0.02;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const nx = (x - 60) / (40 * scale), ny = (y - 62) / (50 * scale);
    const d = nx * nx + ny * ny;
    let v = 0;
    if (d < 1) {
      const gyri = Math.sin(Math.atan2(ny, nx) * 14 + d * 9 + seed) * 0.5 + 0.5;
      const cortex = d > 0.55 ? 0.75 + gyri * 0.25 : 0.38 + 0.2 * Math.sin(nx * 6 + seed) * Math.cos(ny * 5);
      const vent = (Math.abs(nx) - 0.18) ** 2 / 0.02 + (ny + 0.05) ** 2 / 0.1 < 1 ? 0.08 : 1;
      v = cortex * vent;
    }
    v += (r() - 0.5) * 0.08;
    const k = (y * W + x) * 4;
    const c = Math.max(0, Math.min(1, v));
    img.data[k] = c * 255 * 0.95; img.data[k + 1] = c * 255 * 0.75; img.data[k + 2] = c * 255 * 0.55; img.data[k + 3] = 255;
  }
  if (artifact) {
    const copy = new Uint8ClampedArray(img.data);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4, sx = (x + 14) % W, k2 = (y * W + sx) * 4;
      const band = (y % 9 < 2) ? 0.55 : 1;
      for (let c = 0; c < 3; c++) img.data[k + c] = Math.min(255, (copy[k + c] * 0.8 + copy[k2 + c] * 0.35) * band);
    }
  }
  g.putImageData(img, 0, 0);
}

export const PUZZLES = { radar, radio, diffusion, failover, scan };
