// «Шахта»: drill ore veins, fill the crucible, then three forging minigames (мехи → заливка → ковка) decide the quality.
// Rules live in engine/mine.js; this file draws the screen and runs the minigames. ctx comes from app.js.
import {ORES, DRILLS, CRUCIBLE, QUALITY, oreById, newVein, drillHit, drillCost, crucibleInfo, smelt} from '../engine/mine.js';

let ctx = null, pick = {}, last = null;
const $ = s => document.querySelector(s);
const fmt = n => Math.floor(n).toLocaleString('ru-RU');
const M = () => ctx.S.mine;

export function openMine(c) {
  ctx = c;
  if (!M().vein) newVein(M());
  render(true);
}

function render(first = false) {   // only the first render plays the screen fade-in; drill hits redraw in place
  const m = M(), v = m.vein, ore = oreById(v.ore), d = DRILLS[m.drill], next = DRILLS[m.drill + 1], cost = drillCost(m);
  const info = crucibleInfo(pick), have = ORES.filter(o => m.ores[o.id]);
  $('#screen').innerHTML = `<section class="view mine${first ? '' : ' still'}">
    <div class="mine-head"><button class="btn ghost small" data-mine="back">← Кузня</button><h2>Шахта и плавка</h2></div>
    <div class="mine-grid">
      <div class="card mine-vein" style="--oc:${ore.c}">
        <div class="mine-vein-top"><span class="small">Жила</span><b style="color:${ore.c}">${ore.n}</b><span class="small num">${v.hp}/${v.maxHp}</span></div>
        <button class="mine-rock" data-mine="hit" aria-label="Бурить жилу: ${ore.n}"><i></i><span>БУРИТЬ</span></button>
        <div class="prog mine-hp"><i style="width:${v.hp / v.maxHp * 100}%;background:${ore.c}"></i></div>
        <div class="mine-drill"><div><b>${d.n}</b><small>сила ${d.power} · удача +${Math.round(d.luck * 100)}%</small></div>
          ${next ? `<button class="btn small" data-mine="drill" ${ctx.S.credits < cost ? 'disabled' : ''}>${next.n} · <span class="num">${fmt(cost)}</span></button>` : '<span class="badge">МАКС</span>'}</div>
        <p class="small">Лучший бур находит редкую руду: ${ORES.filter(o => o.tier <= m.drill).map(o => `<span style="color:${o.c}">${o.n}</span>`).join(', ')}.</p>
      </div>
      <div class="card mine-crucible">
        <div class="panel-head"><b>Тигель</b><span class="num">${info.count}/${CRUCIBLE.max}</span></div>
        ${have.length ? `<ul class="ore-list">${have.map(o => `<li style="--oc:${o.c}"><i></i><span>${o.n}<small>×${o.mult}${o.trait ? ' · ' + o.trait.split(':')[0] : ''}</small></span>
            <b class="num">${m.ores[o.id] - (pick[o.id] || 0)}</b>
            <button class="btn ghost small" data-mine="minus" data-id="${o.id}" ${pick[o.id] ? '' : 'disabled'} aria-label="Убрать ${o.n}">−</button>
            <b class="num pick">${pick[o.id] || 0}</b>
            <button class="btn ghost small" data-mine="plus" data-id="${o.id}" ${(pick[o.id] || 0) < m.ores[o.id] && info.count < CRUCIBLE.max ? '' : 'disabled'} aria-label="Добавить ${o.n}">+</button></li>`).join('')}</ul>`
          : '<p class="small">Руды пока нет. Бури жилу слева.</p>'}
        <div class="mine-preview">${info.count ? `Сплав ×<b class="num">${info.mult.toFixed(2)}</b>${info.trait ? ` · <span style="color:${info.rarest.c}">${info.trait.n}</span>` : ''}` : 'Положи руду в тигель (1–5 шт.)'}</div>
        <button class="btn wide" data-mine="smelt" ${info.count ? '' : 'disabled'}>Плавить и ковать</button>
        <p class="small">Три этапа: держи жар мехов в зелёной зоне, удерживай поток металла в форме, бей молотом в центр. Качество: ${QUALITY.map(q => `<span style="color:${q.c}">${q.n} ×${q.mult}</span>`).join(' · ')}.</p>
        ${last ? `<div class="mine-last" style="--qc:${last.quality.c}"><b style="color:${last.quality.c}">${last.quality.n} работа</b> · ${Math.round(last.score * 100)}% · мощь <b class="num">${fmt(last.power)}</b> · в Арсенале</div>` : ''}
      </div>
    </div></section>`;
}

/* ---------- minigames ---------- */

const STAGES = ['Мехи', 'Заливка', 'Ковка'];
function overlay(title, hint) {
  let o = $('#mineGame');
  if (!o) { o = document.createElement('div'); o.id = 'mineGame'; o.className = 'mine-game'; document.body.append(o); }
  o.innerHTML = `<div class="mine-game-box" role="dialog" aria-modal="true" aria-label="${title}">
    <div class="mine-steps">${STAGES.map(s => `<span class="${s === title ? 'on' : ''}">${s}</span>`).join('')}</div>
    <h3>${title}</h3><p class="small">${hint}</p><div class="mg-bar"><i class="mg-zone"></i><i class="mg-fill"></i><i class="mg-mark"></i></div>
    <div class="mg-score num"></div><button class="btn wide mg-btn">ЖМИ</button></div>`;
  o.hidden = false;
  return o;
}

/** A stage: runs `tick(dt, t)` every frame for `ms` (or until done()), input via button / Space. Resolves with 0..1. */
function stage(title, hint, setup) {
  return new Promise(resolve => {
    const o = overlay(title, hint), btn = o.querySelector('.mg-btn'), st = setup(o);
    let t0 = performance.now(), last = t0, held = false, over = false, raf = 0;
    const down = e => { e?.preventDefault?.(); held = true; st.press?.(); ctx.sfx.tick(); };
    const up = () => { held = false; };
    const key = e => { if (e.code !== 'Space' && e.key !== 'Enter') return; e.preventDefault(); if (e.type === 'keydown' && !e.repeat) down(); if (e.type === 'keyup') up(); };
    btn.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('keydown', key); addEventListener('keyup', key);
    btn.focus();
    const finish = () => {
      if (over) return; over = true; cancelAnimationFrame(raf);
      removeEventListener('pointerup', up); removeEventListener('keydown', key); removeEventListener('keyup', key);
      const s = Math.max(0, Math.min(1, st.score()));
      o.querySelector('.mg-score').textContent = `${Math.round(s * 100)}%`;
      setTimeout(() => resolve(s), 550);
    };
    const frame = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (st.tick(dt, (now - t0) / 1000, held) === 'done' || now - t0 > st.ms) return finish();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}

const bellows = () => stage('Мехи', 'Жми, чтобы раздуть жар. Держи шкалу в зелёной зоне 4 секунды.', o => {
  const fill = o.querySelector('.mg-fill'), zone = o.querySelector('.mg-zone');
  zone.style.left = '55%'; zone.style.width = '25%';
  let heat = 0.3, inside = 0, total = 0;
  return {ms: 4000, press: () => { heat = Math.min(1, heat + 0.12); },
    tick: (dt) => { heat = Math.max(0, heat - 0.33 * dt); total += dt; if (heat >= 0.55 && heat <= 0.8) inside += dt; fill.style.width = `${heat * 100}%`; },
    score: () => inside / Math.max(total, 0.001) * 1.15};
});

const pour = () => stage('Заливка', 'Зажми кнопку — поток идёт вправо, отпусти — влево. Держи метку в движущейся форме.', o => {
  const zone = o.querySelector('.mg-zone'), mark = o.querySelector('.mg-mark');
  let p = 0.5, inside = 0, total = 0;
  return {ms: 4500,
    tick: (dt, t, held) => {
      p = Math.max(0, Math.min(1, p + (held ? 0.55 : -0.55) * dt));
      const c = 0.5 + 0.32 * Math.sin(t * 1.7) * Math.cos(t * 0.6), w = 0.22;
      zone.style.left = `${(c - w / 2) * 100}%`; zone.style.width = `${w * 100}%`; mark.style.left = `${p * 100}%`;
      total += dt; if (Math.abs(p - c) <= w / 2) inside += dt;
    },
    score: () => inside / Math.max(total, 0.001) * 1.1};
});

const hammer = () => stage('Ковка', 'Бей, когда бегунок в центре. 5 ударов.', o => {
  const zone = o.querySelector('.mg-zone'), mark = o.querySelector('.mg-mark');
  zone.style.left = '45%'; zone.style.width = '10%';
  let p = 0, dir = 1, hits = [];
  return {ms: 15000,
    press: () => { hits.push(Math.max(0, 1 - Math.abs(p - 0.5) / 0.5) ** 1.5); ctx.sfx.hit?.(); },
    tick: (dt) => { p += dir * dt * (1.1 + hits.length * 0.15); if (p > 1) { p = 1; dir = -1; } if (p < 0) { p = 0; dir = 1; } mark.style.left = `${p * 100}%`; if (hits.length >= 5) return 'done'; },
    score: () => hits.length ? hits.reduce((a, b) => a + b, 0) / 5 : 0};
});

async function runSmelt() {
  const info = crucibleInfo(pick);
  if (!info.count) return;
  const scores = [await bellows(), await pour(), await hammer()];
  $('#mineGame').hidden = true;
  const {a, e} = ctx.roll();
  const res = smelt(M(), pick, scores, e.power);
  if (!res) return ctx.toast('Не хватает руды');
  const qi = QUALITY.indexOf(res.quality);
  const tier = Math.max(e.tier, [2, 2, 3, 4, 4][qi]);
  ctx.store(a, {...e, tier, power: res.power});
  last = res; pick = {};
  ctx.sfx.fanfare(Math.min(5, tier)); ctx.vibrate(qi >= 3 ? [40, 30, 90] : 30);
  ctx.toast(`${res.quality.n} работа: ${a.el.n} · ${a.wp.n}, мощь ${fmt(res.power)}${res.info.trait ? ' · ' + res.info.trait.n.split(':')[0] : ''}`);
  ctx.persist(); ctx.hud(); render();
  if (qi >= 3) ctx.burst($('.mine-crucible'), 40, [res.quality.c, '#ffffff', '#00f0ff']);
}

export function mineAction(act, id) {
  const m = M();
  if (act === 'back') return ctx.back();
  if (act === 'hit') {
    const r = drillHit(m);
    ctx.sfx.impact?.(r ? 2 : 1);
    if (r) { ctx.float($('.mine-rock'), `+${r.amount} ${r.ore.n}`); if (r.ore.tier >= 3) ctx.burst($('.mine-rock'), 24, [r.ore.c, '#ffffff']); ctx.persist(); }
    return render();
  }
  if (act === 'drill') {
    const cost = drillCost(m);
    if (cost == null || ctx.S.credits < cost) return;
    ctx.S.credits -= cost; m.drill++; ctx.sfx.coin(); ctx.toast(`Новый бур: ${DRILLS[m.drill].n}`); newVein(m);
    ctx.persist(); ctx.hud(); return render();
  }
  if (act === 'plus') { pick[id] = (pick[id] || 0) + 1; return render(); }
  if (act === 'minus') { pick[id] = Math.max(0, (pick[id] || 0) - 1); return render(); }
  if (act === 'smelt') return runSmelt();
}
