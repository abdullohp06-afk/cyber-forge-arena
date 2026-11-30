// «Районы»: the city-control overlay (CITY CONTROL // КОНТУР ВЛИЯНИЯ). Rules live in engine/city.js; this file only draws
// and wires buttons. Credits go through the game's own addCredits so faction and Разлом bonuses apply and the save stays one.
import {CITY_FACTIONS, DISTRICTS, NET_UPGRADES, PROGRAMS, OP_CAP, OP_REGEN, NODE_MAX, COOL_COST, nodeCost,
  pickFaction, clockSync, owned, reachable, isOurs, nodeIncome, income, accrued, opChance, operate, collect, coolHeat, upgradeNode, upgradeNet} from '../engine/city.js';

let ctx = null, selected = null, timer = 0, lastFocus = null;
const $ = s => document.querySelector(s);
const C = () => ctx.S.city;
const fmt = v => Math.floor(v).toLocaleString('ru-RU');

function countdown() {
  if (C().operations >= OP_CAP) return 'ГОТОВО';
  const s = Math.max(0, Math.ceil((C().opAt + OP_REGEN - Date.now()) / 1000));
  return `${Math.floor(s / 60)}м ${String(s % 60).padStart(2, '0')}с`;
}
const stat = (label, value, note = '') => `<div class="cfx-stat"><span>${label}</span><b>${value}</b><small>${note}</small></div>`;

function factionScreen() {
  const prof = ctx.S.faction;
  return `<section class="cfx-hero"><div class="cfx-hero-copy"><div class="cfx-overline">КАМПАНИЯ ВЛИЯНИЯ // СОХРАНЕНИЕ В ПРОФИЛЕ</div>
    <h2>Перепиши <em>карту</em> города</h2><p class="cfx-copy">Захватывай районы операциями влияния, строй доходные узлы и расширяй сеть по соседним кварталам. Здесь нет забегов и боевых волн: это отдельный стратегический слой кампании.</p></div>
    <div class="cfx-core-art" aria-hidden="true"><div class="cfx-orb">⌘</div></div></section>
    <div class="cfx-section-title"><h3>ВЫБЕРИ СТОРОНУ</h3><small>${prof ? 'НАЙДЕНА ФРАКЦИЯ В ПРОФИЛЕ' : 'ВЫБОР ТОЛЬКО ДЛЯ КАРТЫ'}</small></div>
    <div class="cfx-faction-cards">${Object.entries(CITY_FACTIONS).map(([id, f]) =>
      `<button class="cfx-faction-card" style="--faction:${f.color}" data-city="faction" data-value="${id}"><span>${f.emoji}</span><b>${f.name}</b><small>${f.perk}</small><em>${prof === id ? 'ФРАКЦИЯ ПРОФИЛЯ' : 'РАЗВЕРНУТЬ ШТАБ'}</em></button>`).join('')}</div>`;
}

function district(d) {
  const c = C(), owner = c.owners[d.id] || null, ours = isOurs(c, d.id), reach = reachable(c, d);
  const pct = ours ? 100 : c.progress[d.id] || 0, oc = owner ? CITY_FACTIONS[owner].color : '#75849d';
  const side = ours ? 'ТВОЯ СЕТЬ' : owner ? CITY_FACTIONS[owner].name.toUpperCase() : d.rival ? CITY_FACTIONS[d.rival].name.toUpperCase() : 'НЕЙТРАЛЬНЫЙ';
  return `<button class="cfx-district ${ours ? 'ours' : owner ? 'hostile' : 'neutral'}${reach ? '' : ' locked'}${selected === d.id ? ' selected' : ''}" data-city="district" data-value="${d.id}"
      style="--faction:${oc}" aria-label="${d.name}, ${ours ? 'под контролем' : reach ? 'доступен' : 'закрыт'}" aria-pressed="${selected === d.id}">
    <span class="cfx-district-top"><span>${d.code}</span><b>${ours ? `УР. ${c.levels[d.id] || 1}` : reach ? 'ДОСТУПЕН' : 'ЗАКРЫТ'}</b></span>
    <span class="cfx-district-icon" aria-hidden="true">${d.icon}</span><strong>${d.name}</strong>
    <span class="cfx-control-track"><i style="width:${pct}%;background:${ours ? CITY_FACTIONS[c.faction].color : oc}"></i></span>
    <span class="cfx-district-bottom"><small>${side}</small><small>${d.income}/ч</small></span></button>`;
}

function detail() {
  const c = C(), d = DISTRICTS.find(x => x.id === selected);
  if (!d) return `<div class="cfx-region-detail cfx-region-empty"><span class="cfx-region-icon">⌖</span><div><b>Выбери узел на карте</b><small>Соседние районы доступны для операций, свои можно развивать.</small></div></div>`;
  const ours = isOurs(c, d.id), owner = c.owners[d.id] || null, reach = reachable(c, d), pct = ours ? 100 : c.progress[d.id] || 0;
  let action;
  if (ours) {
    const lvl = c.levels[d.id] || 1, cost = nodeCost(lvl);
    action = `<div class="cfx-region-owned"><b>УЗЕЛ ГЕНЕРИРУЕТ ${nodeIncome(c, d)} КРЕДИТОВ / ЧАС</b><small>Уровень выше — больше доход сети.</small>
      <button class="cfx-btn cfx-btn-secondary" data-city="node" data-value="${d.id}" ${lvl >= NODE_MAX || c.influence < cost ? 'disabled' : ''}>${lvl >= NODE_MAX ? 'МАКСИМУМ' : `УЛУЧШИТЬ УЗЕЛ · ${cost} ВЛИЯНИЯ`}</button></div>`;
  } else if (!reach) {
    action = `<div class="cfx-region-owned"><b>НЕТ ПОДКЛЮЧЕНИЯ К СЕТИ</b><small>Захвати один из соседних узлов, чтобы открыть этот район.</small></div>`;
  } else {
    action = `<div class="cfx-protocols">${PROGRAMS.map(p => `<button class="cfx-protocol" data-city="op" data-value="${d.id}:${p.id}" ${c.operations < 1 || c.influence < p.cost ? 'disabled' : ''}>
        <span>${p.icon}</span><b>${p.name}</b><small>+${p.amount}% · ${Math.round(opChance(c, d, p.id) * 100)}% успеха · −${p.cost} влияния</small></button>`).join('')}</div>
      <div class="cfx-region-bottom"><small>ТЕПЛОВОЙ СЛЕД ${c.heat}% · со временем ослабевает</small>
        <button class="cfx-btn cfx-btn-secondary" data-city="cool" ${c.heat < 8 || c.influence < COOL_COST ? 'disabled' : ''}>ОЧИСТИТЬ СЛЕД · ${COOL_COST}</button></div>`;
  }
  const who = ours ? 'ТВОЙ УЗЕЛ' : owner ? `СОПЕРНИК: ${CITY_FACTIONS[owner].name}` : d.rival ? `ЗАЩИТНИК: ${CITY_FACTIONS[d.rival].name}` : 'НЕЙТРАЛЬНАЯ ЗОНА';
  return `<section class="cfx-region-detail" style="--faction:${CITY_FACTIONS[ours ? c.faction : d.rival || 'abyss'].color}">
    <div class="cfx-region-head"><span class="cfx-region-icon">${d.icon}</span><div><span class="cfx-kicker">${d.code} // ${who.toUpperCase()}</span><h3>${d.name}</h3></div>
      <button class="cfx-close cfx-region-close" data-city="clear" aria-label="Снять выбор">×</button></div>
    <div class="cfx-region-body"><div class="cfx-region-info"><span>ОХРАНА <b>${d.guard}%</b></span><span>БАЗОВЫЙ ДОХОД <b>${d.income}/ч</b></span><span>СВЯЗЬ <b>${d.links.length} СОСЕДА</b></span></div>
      <div class="cfx-region-progress"><div><span>ТВОЁ ВЛИЯНИЕ</span><b>${pct}%</b></div><div class="cfx-control-track"><i style="width:${pct}%;background:${CITY_FACTIONS[c.faction].color}"></i></div></div>
      ${action}</div></section>`;
}

function dashboard() {
  const c = C();
  if (!c.faction) return factionScreen();
  clockSync(c);
  const f = CITY_FACTIONS[c.faction], bank = accrued(c);
  return `<section class="cfx-hero"><div class="cfx-hero-copy"><div class="cfx-overline">КАМПАНИЯ ВЛИЯНИЯ // ${f.name.toUpperCase()}</div><h2>Город — это <em>ресурс</em></h2>
      <p class="cfx-copy">Каждый узел меняет экономику сети. Расширяйся по соседним районам, собирай влияние и превращай захваченную инфраструктуру в доход кузни.</p></div>
      <div class="cfx-core-art" aria-hidden="true"><div class="cfx-orb">⌘</div></div></section>
    <div class="cfx-stats">${stat('ОПЕРАЦИИ', `${c.operations}/${OP_CAP}`, c.operations === OP_CAP ? 'готовы к запуску' : `следующая через ${countdown()}`)}
      ${stat('РАЙОНЫ', `${owned(c).length}/${DISTRICTS.length}`, 'под твоим контролем')}${stat('ДОХОД СЕТИ', `${income(c)}/ч`, 'кредиты кузни')}${stat('ВЛИЯНИЕ', c.influence, 'валюта развития')}</div>
    <div class="cfx-income-banner"><div><span class="cfx-kicker">СЕТЬ НАКОПИЛА</span><b>${fmt(bank.credits)} кредитов</b>
      <small>за ${bank.hours.toLocaleString('ru-RU', {maximumFractionDigits: 1})} ч · максимум 72 ч</small></div>
      <button class="cfx-btn" data-city="collect" ${bank.credits < 1 ? 'disabled' : ''}>ЗАБРАТЬ ДОХОД</button></div>
    <div class="cfx-section-title"><h3>КАРТА МЕГАПОЛИСА</h3><small>ОТКРЫВАЙ РАЙОНЫ ЧЕРЕЗ СОСЕДНИЕ УЗЛЫ</small></div>
    <div class="cfx-map-legend"><span><i style="--faction:${f.color}"></i> твоя сеть</span><span><i class="neutral"></i> нейтральный</span><span><i class="hostile"></i> занят</span></div>
    <div class="cfx-map-grid">${DISTRICTS.map(district).join('')}</div>${detail()}
    <div class="cfx-section-title"><h3>АПГРЕЙДЫ СЕТИ</h3><small>ИНВЕСТИРУЙ ВЛИЯНИЕ</small></div>
    <div class="cfx-grid">${Object.entries(NET_UPGRADES).map(([id, u]) => {
      const lvl = c.upgrades[id], cost = u.costs[lvl];
      return `<article class="cfx-upgrade"><span class="cfx-upgrade-icon" aria-hidden="true">${u.icon}</span><b>${u.name} · ${lvl}/3</b><p>${u.text}</p>
        <small>${lvl === 3 ? 'МАКСИМУМ' : `${cost} ВЛИЯНИЯ`}</small><button class="cfx-btn cfx-btn-secondary" data-city="net" data-value="${id}" ${lvl === 3 || c.influence < cost ? 'disabled' : ''}>${lvl === 3 ? 'ГОТОВО' : 'УЛУЧШИТЬ'}</button></article>`;
    }).join('')}</div>
    <p class="cfx-footnote">Операции восстанавливаются со временем. Доход копится, пока ты не в игре, и собирается в кредиты кузни.</p>`;
}

function render() { const el = $('#cfxContent'); if (el) el.innerHTML = dashboard(); }
const done = msg => { ctx.persist(); render(); if (msg) ctx.toast(msg); };

function act(a, v) {
  const c = C();
  if (a === 'close') return closeCity();
  if (a === 'faction') { if (pickFaction(c, v)) { selected = CITY_FACTIONS[v].home; done('Штаб фракции закреплён в домашнем районе'); } return; }
  if (a === 'district') { selected = v; render(); $('.cfx-region-detail')?.scrollIntoView({behavior: 'smooth', block: 'nearest'}); return; }
  if (a === 'clear') { selected = null; render(); return; }
  if (a === 'collect') {
    const bank = collect(c);
    if (!bank) return ctx.toast('Сеть ещё не накопила целый кредит');
    ctx.addCredits(bank.credits); ctx.hud();
    return done(`+${fmt(bank.credits)} кредитов кузни зачислено`);
  }
  if (a === 'op') {
    const [id, prog] = v.split(':'), r = operate(c, id, prog);
    selected = id;
    if (r.error) return done(r.error === 'blocked' ? '' : r.error);
    if (!r.ok) return done(r.alarm ? 'След обнаружен: усилена охрана района' : 'Операция сорвана: охрана перехватила сигнал');
    return done(r.captured ? `Район «${r.captured.name}» подключён к сети · +18 влияния` : `Операция успешна · контроль района ${r.progress}%`);
  }
  if (a === 'cool') return coolHeat(c) && done('Тепловой след сброшен');
  if (a === 'node') return done(upgradeNode(c, v) ? 'Узел улучшен · доход повышен' : 'Недостаточно влияния для апгрейда');
  if (a === 'net') return done(upgradeNet(c, v) ? `${NET_UPGRADES[v].name} улучшен` : 'Недостаточно влияния');
}

function onKey(e) {
  const ov = $('#cfxCity');
  if (!ov || ov.hidden) return;
  if (e.key === 'Escape') closeCity();
  if (e.key === 'Tab') {                                   // keep focus inside the dialog
    const list = [...ov.querySelectorAll('button:not(:disabled)')];
    if (!list.length) return;
    if (e.shiftKey && document.activeElement === list[0]) { e.preventDefault(); list.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === list.at(-1)) { e.preventDefault(); list[0].focus(); }
  }
}

/** Open the city map. `c` = {S, persist, addCredits, hud, toast}. */
export function openCity(c) {
  ctx = c;
  let ov = $('#cfxCity');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'cfx-overlay'; ov.id = 'cfxCity'; ov.hidden = true;
    ov.innerHTML = `<section class="cfx-shell" role="dialog" aria-modal="true" aria-labelledby="cfxTitle"><header class="cfx-topline"><div class="cfx-brand"><span class="cfx-brand-icon" aria-hidden="true">⌘</span>
      <div><div class="cfx-kicker">CYBER FORGE // CITY CONTROL</div><div class="cfx-title" id="cfxTitle">КОНТУР ВЛИЯНИЯ</div></div></div>
      <button class="cfx-close" type="button" data-city="close" aria-label="Закрыть">×</button></header><div class="cfx-content" id="cfxContent"></div></section>`;
    ov.addEventListener('click', e => {
      if (e.target === ov) return closeCity();
      const b = e.target.closest('[data-city]');
      if (b && !b.disabled) act(b.dataset.city, b.dataset.value);
    });
    document.body.append(ov);
    document.addEventListener('keydown', onKey);
  }
  if (!C().faction && CITY_FACTIONS[ctx.S.faction] && pickFaction(C(), ctx.S.faction)) { selected = CITY_FACTIONS[ctx.S.faction].home; ctx.persist(); }
  lastFocus = document.activeElement;
  ov.hidden = false;
  document.querySelector('.cfx-navtab')?.setAttribute('aria-expanded', 'true');
  render();
  ov.querySelector('.cfx-close')?.focus();
  clearInterval(timer);
  timer = setInterval(() => {                               // live countdown and bank while the map is open
    if (ov.hidden) return clearInterval(timer);
    clockSync(C());
    const note = $('.cfx-stats .cfx-stat:first-child small'), ops = $('.cfx-stats .cfx-stat:first-child b');
    if (note) note.textContent = C().operations === OP_CAP ? 'готовы к запуску' : `следующая через ${countdown()}`;
    if (ops) ops.textContent = `${C().operations}/${OP_CAP}`;
  }, 1000);
}

export function closeCity() {
  const ov = $('#cfxCity');
  if (!ov || ov.hidden) return;
  ov.hidden = true;
  clearInterval(timer);
  document.querySelector('.cfx-navtab')?.setAttribute('aria-expanded', 'false');
  ctx?.persist();
  lastFocus?.focus?.();
}

/** HUD hint: credits waiting in the network (shown as a dot on the «Районы» button). */
export const cityReady = S => !!S.city?.faction && accrued(S.city).credits >= 50;
