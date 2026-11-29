// Raid boss scene over the arena art. The boss attacks on a fixed, readable rhythm:
// idle → telegraph (a red ring closes in and the core flares: strike now to counter) → slam (shockwave, stuns the squad).
// Armor plates break off as HP drops, and each phase (bossPhase) speeds the rhythm up (BOSS_TEMPO).
// hit() freezes the scene for a beat (hit-stop) so every blow lands with weight.
import {photoLayout} from './locationArt.js';
import {BOSS_TEMPO, bossPhase} from '../engine/rpg.js';

const HUES = {b1: '#f59e0b', b2: '#38bdf8', b3: '#a3e635', b4: '#c084fc', b5: '#ff7a18'};
const PLATES = 10, RAGE = '#ff2d55', ROMAN = ['', 'I', 'II', 'III'];

export function createBossStage(canvas, boss, {onTele, onSlam} = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d'), hue = HUES[boss.id] ?? RAGE;
  let W = 0, H = 0, raf = 0, running = false, visible = true, last = 0, clock = 0, freezeUntil = 0;
  let frac = boss.hp / boss.maxHp, phase = bossPhase(boss), mode = 'idle', modeEnd = 0, nextTele = 1600;
  let plates = Math.ceil(frac * PLATES), shake = 0, flash = 0, flashC = '#fff', core = 0, knock = 0, banner = null;
  let sparks = [], debris = [], nums = [], waves = [];
  const embers = Array.from({length: reduced ? 0 : 26}, () => ({x: Math.random(), y: Math.random(), v: 0.0006 + Math.random() * 0.0012, s: 1 + Math.random() * 2}));
  const tempo = () => BOSS_TEMPO[phase - 1];
  const geo = () => { const R = Math.min(W * 0.2, H * 0.27); return {R, bx: W / 2 + knock, by: H * 0.43, floor: H * 0.84}; };
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;                       // off-screen the fight holds still: no slams you can't see, no battery drain
    if (visible && running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }) : null;

  function resize() {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  function shatter(from, to, speed = 1) {           // plates [from, to) break off and fall
    const {R, bx, by} = geo();
    for (let i = from; i < to; i++) {
      const a = (i + 0.5) / PLATES * Math.PI * 2 - Math.PI / 2;
      debris.push({x: bx + Math.cos(a) * R * 1.18, y: by + Math.sin(a) * R * 1.18, vx: Math.cos(a) * 3 * speed, vy: Math.sin(a) * 2 * speed - 3, a, va: (Math.random() - 0.5) * 0.3, life: 70});
    }
  }

  function burstSparks(x, y, n, c) {
    for (let i = 0; i < (reduced ? 3 : n); i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 7;
      sparks.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 20 + Math.random() * 20, c: i % 3 ? c : '#fff'});
    }
    if (sparks.length > 200) sparks.splice(0, sparks.length - 200);
  }

  function slam() {
    const {floor} = geo();
    waves.push({r: 12, life: 1, y: floor});
    shake = 14; flash = 0.35; flashC = RAGE;
    onSlam?.();
  }

  function update(dt) {
    const f = dt / 16.7;
    clock += dt;
    if (mode === 'idle' && clock >= nextTele) { mode = 'tele'; modeEnd = clock + tempo().tele; onTele?.(); }
    else if (mode === 'tele' && clock >= modeEnd) { mode = 'idle'; nextTele = clock + tempo().cycle - tempo().tele; slam(); }
    else if (mode === 'stagger' && clock >= modeEnd) mode = 'idle';
    shake *= Math.pow(0.82, f); flash *= Math.pow(0.86, f); core *= Math.pow(0.8, f); knock *= Math.pow(0.85, f);
    for (const p of sparks) { p.vy += 0.25 * f; p.x += p.vx * f; p.y += p.vy * f; p.life -= f; }
    for (const p of debris) { p.vy += 0.35 * f; p.x += p.vx * f; p.y += p.vy * f; p.a += p.va * f; p.life -= f; }
    for (const n of nums) { n.y -= 0.9 * f; n.life -= 0.02 * f; }
    for (const w of waves) { w.r += 9 * f; w.life -= 0.035 * f; }
    for (const e of embers) { e.y -= e.v * dt; if (e.y < 0) { e.y = 1; e.x = Math.random(); } }
    if (banner) { banner.life -= 0.012 * f; if (banner.life <= 0) banner = null; }
    sparks = sparks.filter(p => p.life > 0); debris = debris.filter(p => p.life > 0);
    nums = nums.filter(n => n.life > 0); waves = waves.filter(w => w.life > 0);
  }

  function arenaFloor(floor) {                      // perspective grid: the floor recedes toward the boss
    const vx = W / 2, vy = H * 0.5, c = phase === 3 ? RAGE : hue;
    ctx.strokeStyle = c; ctx.lineWidth = 1;
    ctx.globalAlpha = 0.22;
    for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(vx + i * 8, floor - 18); ctx.lineTo(vx + i * W * 0.16, H); ctx.stroke(); }
    for (let k = 0; k < 5; k++) { const y = floor - 18 + Math.pow(k / 4, 1.8) * (H - floor + 18); ctx.globalAlpha = 0.1 + k * 0.05; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  function draw() {
    const {R, bx, floor} = geo(), t = clock / 1000;
    const tp = mode === 'tele' ? 1 - (modeEnd - clock) / tempo().tele : 0;                 // 0 → 1 across the wind-up
    const by = geo().by + (reduced ? 0 : Math.sin(t * 1.6) * 4) - tp * 8;
    const c = phase === 3 ? RAGE : hue;
    ctx.save();
    if (shake > 0.4 && !reduced) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = '#05040c'; ctx.fillRect(-20, -20, W + 40, H + 40);
    const L = photoLayout('arena', W, H, 0.6);
    if (L) { ctx.globalAlpha = 0.45; ctx.drawImage(L.im, L.dx, L.dy, L.dw, L.dh); ctx.globalAlpha = 1; }
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, phase === 3 ? 'rgba(60,0,16,0.7)' : 'rgba(8,4,24,0.65)'); bg.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    arenaFloor(floor);

    ctx.globalCompositeOperation = 'lighter';
    for (const e of embers) { ctx.globalAlpha = 0.5 * e.y; ctx.fillStyle = c; ctx.fillRect(e.x * W, e.y * H, e.s, e.s); }
    ctx.globalAlpha = 1;
    if (tp > 0) {                                   // danger zone fills the floor under the boss
      const z = ctx.createRadialGradient(bx, floor, 4, bx, floor, W * 0.5);
      z.addColorStop(0, `rgba(255,45,85,${0.45 * tp})`); z.addColorStop(1, 'rgba(255,45,85,0)');
      ctx.fillStyle = z; ctx.fillRect(0, floor - H * 0.2, W, H * 0.4);
    }
    const aura = ctx.createRadialGradient(bx, by, R * 0.3, bx, by, R * (2 + tp));
    aura.addColorStop(0, c + (tp > 0 ? 'aa' : '55')); aura.addColorStop(1, c + '00');
    ctx.fillStyle = aura; ctx.fillRect(bx - R * 3, by - R * 3, R * 6, R * 6);
    ctx.globalCompositeOperation = 'source-over';

    const s = 1 + tp * 0.12;                         // the boss swells as it winds up
    ctx.save(); ctx.translate(bx, by); ctx.scale(s, s);
    for (let i = 0; i < plates; i++) {               // armor ring: one plate per tenth of HP
      const a0 = i / PLATES * Math.PI * 2 - Math.PI / 2 + 0.05, a1 = (i + 1) / PLATES * Math.PI * 2 - Math.PI / 2 - 0.05;
      ctx.beginPath(); ctx.arc(0, 0, R * 1.36, a0, a1); ctx.arc(0, 0, R * 0.98, a1, a0, true); ctx.closePath();
      ctx.fillStyle = '#141826'; ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.stroke();
    }
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 0.9);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, tp > 0 ? '#ffd0d8' : c); g.addColorStop(1, '#0a0612');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2); ctx.fill();
    const open = mode === 'stagger' ? 0.02 : 0.12 + tp * 0.2 + (phase - 1) * 0.04;          // the eye: shut when staggered, wide on the wind-up
    ctx.fillStyle = '#05040c'; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.62, R * (open + 0.06), 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = tp > 0 || phase === 3 ? RAGE : '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.5, R * open, 0, 0, Math.PI * 2); ctx.fill();
    if (core > 0.02) { ctx.globalAlpha = core; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.restore();

    if (tp > 0) {                                    // the telegraph ring closes in: when it meets the armor, the slam lands
      const r = R * (2.4 - tp * 1.05);
      ctx.strokeStyle = RAGE; ctx.lineWidth = 2 + tp * 4; ctx.globalAlpha = 0.5 + tp * 0.5;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      label(`⚠ ЗАРЯД · БЕЙ СЕЙЧАС`, W / 2, 20, RAGE, 13);
    } else if (mode === 'stagger') label('ОГЛУШЁН', W / 2, 20, '#ffe066', 13);

    ctx.globalCompositeOperation = 'lighter';
    for (const w of waves) { ctx.globalAlpha = w.life; ctx.strokeStyle = RAGE; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(bx, w.y, w.r, w.r * 0.22, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.lineCap = 'round'; ctx.lineWidth = 2;
    for (const p of sparks) { ctx.globalAlpha = Math.min(1, p.life / 15); ctx.strokeStyle = p.c; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    for (const p of debris) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.globalAlpha = Math.min(1, p.life / 30);
      ctx.fillStyle = '#141826'; ctx.strokeStyle = c; ctx.fillRect(-R * 0.18, -R * 0.08, R * 0.36, R * 0.16); ctx.strokeRect(-R * 0.18, -R * 0.08, R * 0.36, R * 0.16);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const n of nums) { ctx.globalAlpha = Math.min(1, n.life * 2); label(n.text, n.x, n.y, n.c, n.big ? 22 : 15); }
    ctx.globalAlpha = 1;
    if (banner) { ctx.globalAlpha = Math.min(1, banner.life * 2.5); label(banner.text, W / 2, H * 0.72, banner.c, 22); ctx.globalAlpha = 1; }
    if (flash > 0.02 && !reduced) { ctx.globalAlpha = flash; ctx.fillStyle = flashC; ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }
    ctx.restore();
  }

  function label(text, x, y, color, size) {
    ctx.font = `900 ${size}px Orbitron, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    if (!canvas.isConnected) { api.stop(); return; }
    if (!visible) return;                            // the IntersectionObserver restarts the loop
    const dt = Math.min(50, now - last); last = now;
    if (now >= freezeUntil) update(dt);              // hit-stop: the world holds for a beat on impact
    draw();
    raf = requestAnimationFrame(frame);
  }

  const api = {
    start() { if (running) return; running = true; resize(); io?.observe(canvas); last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); raf = 0; io?.disconnect(); },
    resize,
    /** True while the wind-up is on screen: a strike now counters it. */
    telegraphing: () => mode === 'tele',
    dead: () => mode === 'dead',
    /** New HP after a hit: breaks lost plates, announces a phase change. */
    setState(b) {
      frac = b.hp / b.maxHp;
      const p = Math.ceil(frac * PLATES);
      if (p < plates) { shatter(p, plates); plates = p; }
      const ph = bossPhase(b);
      if (ph > phase) {
        phase = ph; banner = {text: ph === 3 ? `ФАЗА ${ROMAN[ph]} · ЯРОСТЬ` : `ФАЗА ${ROMAN[ph]}`, c: ph === 3 ? RAGE : hue, life: 1};
        flash = 0.5; flashC = ph === 3 ? RAGE : '#fff'; shake = 10;
        if (mode !== 'tele') nextTele = clock + 1400;
      }
    },
    /** One blow. text: the damage label; counter / flux / weak shape the impact. */
    hit({text = '', counter = false, flux = false, weak = false} = {}) {
      const big = counter || flux, {R, bx, by} = geo();
      freezeUntil = performance.now() + (big ? 110 : 60);
      knock = (Math.random() < 0.5 ? -1 : 1) * (big ? 18 : 9); core = big ? 1 : 0.6; shake = big ? 9 : 5;
      burstSparks(bx, by + R * 0.3, big ? 26 : 14, weak ? '#34d399' : big ? '#ffe066' : hue);
      nums.push({text, x: bx + (Math.random() - 0.5) * R, y: by - R * 0.6, c: counter ? '#ffe066' : weak ? '#34d399' : flux ? '#00f0ff' : '#fff', big, life: 1});
      if (counter && mode === 'tele') {               // the wind-up is broken: the boss reels and the next slam is pushed back
        mode = 'stagger'; modeEnd = clock + 800; nextTele = clock + tempo().cycle;
        banner = {text: 'КОНТРУДАР!', c: '#ffe066', life: 1};
      }
    },
    kill() {
      mode = 'dead'; shatter(0, plates, 2); plates = 0;
      const {bx, by} = geo();
      burstSparks(bx, by, 60, hue); waves.push({r: 12, life: 1, y: geo().floor});
      flash = 0.8; flashC = '#fff'; shake = 18; core = 1; freezeUntil = performance.now() + 160;
      banner = {text: 'ПОВЕРЖЕН', c: '#ffe066', life: 1.4};
    },
    debug: () => ({mode, phase, plates, running, visible, clock}),
  };
  return api;
}
