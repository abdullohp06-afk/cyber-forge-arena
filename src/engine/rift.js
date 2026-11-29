// Разлом (ОПЕРАЦИЯ · БЕЗДНА-09): a five-node expedition into the Null Layer, then the guardian at the bottom.
// Each node the player picks a route (risk vs loot); a win banks shards and credits, pushes the hull and resonance;
// a loss chips the hull. At 100 resonance a burst pays 75% extra shards. Leaving early keeps part of the haul.
// Shards buy permanent gear (RIFT_UPGRADES) that also helps in the Arena and the forge. Pure functions over the save.

export const RIFT_DEPTH = 5;

export const RIFT_ROUTES = [
  {id: 'salvage', name: 'Сбор ресурсов', icon: '⬡', desc: 'Низкий риск · ремонт корпуса', danger: 0.42, loot: 0.72, repair: 16, resonance: 12},
  {id: 'hunt', name: 'Охота на стража', icon: '⚔', desc: 'Средний риск · стабильные ядра', danger: 0.62, loot: 1.12, repair: 5, resonance: 25},
  {id: 'anomaly', name: 'Охота за реликтом', icon: '✧', desc: 'Высокий риск · реликт и крупная добыча', danger: 0.82, loot: 1.7, repair: 0, resonance: 42},
];

/** Relics last for one expedition; a won anomaly node grants one the run doesn't have yet. */
export const RIFT_RELICS = [
  {id: 'singularity', name: 'Сингулярное ядро', icon: '◉', desc: '+12% силы в этой экспедиции', power: 0.12},
  {id: 'aegis', name: 'Эгида нулевого слоя', icon: '⬡', desc: '+22 к корпусу', hull: 22},
  {id: 'echo', name: 'Эхо кузницы', icon: '⌁', desc: '+18% осколков за узел', loot: 0.18},
  {id: 'leech', name: 'Паразитный контур', icon: '⌬', desc: 'Восстанавливает 12 корпуса после победы', heal: 12},
  {id: 'resonator', name: 'Резонатор глубины', icon: '⟡', desc: '+18 к резонансу после каждого узла', resonance: 18},
];

/** Permanent gear bought with shards: cost = base × (level + 1). */
export const RIFT_UPGRADES = [
  {id: 'edge', name: 'Фазовый резак', icon: '⚔', desc: '+8% боевой мощи в рейде · +2% силы отряда в Арене за уровень', base: 8, max: 5},
  {id: 'hull', name: 'Живой корпус', icon: '⬡', desc: '+14 прочности в начале вылазки', base: 6, max: 5},
  {id: 'extractor', name: 'Грави-экстрактор', icon: '✧', desc: '+12% осколков в Разломе · +2% кредитов во всех режимах за уровень', base: 10, max: 5},
  {id: 'pulse', name: 'Тактический отклик', icon: 'ϟ', desc: '+2 к силе удара в Арене за уровень', base: 12, max: 5},
];

export const freshRift = () => ({shards: 0, best: 0, wins: 0, upgrades: {edge: 0, hull: 0, extractor: 0, pulse: 0}, run: null});

const int = (v, lo, hi, d = 0) => Math.max(lo, Math.min(hi, Math.floor(Number(v) || d)));
const frac = v => Math.max(0, Math.min(1, Number(v) || 0));

/** Rift state from a save (or an imported file): every field clamped, unknown relics dropped. */
export function sanitizeRift(r) {
  const out = freshRift();
  if (!r || typeof r !== 'object' || Array.isArray(r)) return out;
  const up = r.upgrades && typeof r.upgrades === 'object' ? r.upgrades : {}, run = r.run && typeof r.run === 'object' ? r.run : null;
  out.shards = int(r.shards, 0, Number.MAX_SAFE_INTEGER);
  out.best = int(r.best, 0, RIFT_DEPTH + 1);
  out.wins = int(r.wins, 0, Number.MAX_SAFE_INTEGER);
  out.upgrades = Object.fromEntries(RIFT_UPGRADES.map(u => [u.id, int(up[u.id], 0, u.max)]));
  if (run && Number.isInteger(run.depth) && run.depth >= 0 && run.depth <= RIFT_DEPTH) out.run = {
    depth: run.depth,
    hull: int(run.hull, 0, 180),
    maxHull: int(run.maxHull, 60, 180, 100),
    powerBonus: frac(run.powerBonus),
    lootBonus: frac(run.lootBonus),
    resonance: int(run.resonance, 0, 99),
    relics: Array.isArray(run.relics) ? run.relics.filter(id => RIFT_RELICS.some(x => x.id === id)).slice(0, 8) : [],
    heldShards: int(run.heldShards, 0, Number.MAX_SAFE_INTEGER),
    heldCredits: int(run.heldCredits, 0, Number.MAX_SAFE_INTEGER),
  };
  return out;
}

const relicSum = (run, key) => run.relics.reduce((t, id) => t + (RIFT_RELICS.find(x => x.id === id)?.[key] || 0), 0);

/** Start an expedition. Needs at least one weapon and no run in progress. */
export function startRun(S) {
  if (S.rift?.run || !S.arsenal?.length) return false;
  const hull = 100 + (S.rift.upgrades.hull || 0) * 14;
  S.rift.run = {depth: 0, hull, maxHull: hull, powerBonus: 0, lootBonus: 0, resonance: 0, relics: [], heldShards: 0, heldCredits: 0};
  return true;
}

/** One node down `routeId` with the squad's `squadPower`. Mutates the run; returns what happened, or null if not allowed. */
export function resolveNode(S, squadPower, routeId, rng = Math.random) {
  const run = S.rift?.run, route = RIFT_ROUTES.find(r => r.id === routeId);
  if (!run || !route || run.depth >= RIFT_DEPTH || run.hull <= 0) return null;
  const sector = run.depth, up = S.rift.upgrades, base = Math.max(80, squadPower);
  const playerPower = Math.round(base * (1 + (up.edge || 0) * 0.08 + run.powerBonus + relicSum(run, 'power')) * (0.96 + rng() * 0.08));
  const targetPower = Math.round(base * (route.danger + sector * 0.04) * (0.98 + rng() * 0.08));
  const won = playerPower >= targetPower;
  const shards = Math.round((2 + sector * 1.7) * route.loot * (1 + (up.extractor || 0) * 0.12 + run.lootBonus + relicSum(run, 'loot')));
  const credits = Math.round(base * 0.015 * route.loot * (sector + 1));
  const missing = RIFT_RELICS.filter(x => !run.relics.includes(x.id));
  const relic = won && routeId === 'anomaly' && missing.length ? missing[Math.floor(rng() * missing.length)] : null;
  const resonanceGain = Math.max(1, Math.round(route.resonance + relicSum(run, 'resonance')));
  let resonanceBurst = false, resonanceBonus = 0;
  if (won) {
    run.resonance += resonanceGain;
    if (run.resonance >= 100) { run.resonance -= 100; resonanceBurst = true; resonanceBonus = Math.round(shards * 0.75); }
    run.heldShards += shards + resonanceBonus;
    run.heldCredits += credits;
    run.powerBonus += 0.035;
    run.hull = Math.min(run.maxHull, run.hull - (routeId === 'salvage' ? 0 : 4) + route.repair + relicSum(run, 'heal'));
    if (routeId === 'anomaly') run.powerBonus += 0.04;
    if (relic) { run.relics.push(relic.id); run.hull = Math.min(run.maxHull, run.hull + (relic.hull || 0)); }
    run.depth++;
  } else {
    run.resonance = Math.min(99, run.resonance + Math.floor(resonanceGain * 0.45));
    run.hull = Math.max(0, run.hull - (routeId === 'salvage' ? 18 : routeId === 'anomaly' ? 34 : 26) - sector * 2);
  }
  return {won, route, sector, playerPower, targetPower, shards: won ? shards + resonanceBonus : 0, credits: won ? credits : 0,
          relic, resonanceGain, resonanceBurst, resonanceBonus, run};
}

/** The guardian at the bottom (НУЛЕВОЕ ЯДРО). A win pays the whole haul plus a bonus and ends the run. */
export function fightGuardian(S, squadPower, rng = Math.random) {
  const run = S.rift?.run;
  if (!run || run.depth < RIFT_DEPTH || run.hull <= 0) return null;
  const base = Math.max(80, squadPower);
  const playerPower = Math.round(base * (1 + (S.rift.upgrades.edge || 0) * 0.08 + run.powerBonus + relicSum(run, 'power')) * (0.95 + rng() * 0.1));
  const targetPower = Math.round(base * 0.96 * (0.98 + rng() * 0.06));
  const won = playerPower >= targetPower;
  if (!won) { run.hull = Math.max(0, run.hull - 38); return {won, playerPower, targetPower, run}; }
  const shards = run.heldShards + 18 + Math.floor(run.depth * 2), credits = run.heldCredits + Math.round(base * 0.18);
  S.rift.shards += shards; S.rift.best = Math.max(S.rift.best, run.depth + 1); S.rift.wins++; S.rift.run = null;
  return {won, playerPower, targetPower, shards, credits, run};
}

/** Leave with the haul: 65% of it, 80% once at the guardian's door. */
export function extract(S) {
  const run = S.rift?.run;
  if (!run) return null;
  const keep = run.depth >= RIFT_DEPTH ? 0.8 : 0.65, shards = Math.floor(run.heldShards * keep), credits = Math.floor(run.heldCredits * keep);
  S.rift.shards += shards; S.rift.best = Math.max(S.rift.best, run.depth); S.rift.run = null;
  return {shards, credits, depth: run.depth};
}

/** The hull broke: an emergency pull-out keeps a quarter of the haul. */
export function collapse(S) {
  const run = S.rift?.run;
  if (!run) return null;
  const shards = Math.floor(run.heldShards * 0.25), credits = Math.floor(run.heldCredits * 0.25);
  S.rift.shards += shards; S.rift.best = Math.max(S.rift.best, run.depth); S.rift.run = null;
  return {shards, credits, depth: run.depth};
}

/** Shard price of the next level of a gear piece, or null when maxed / unknown. */
export function riftUpgradeCost(S, id) {
  const u = RIFT_UPGRADES.find(x => x.id === id), lvl = S.rift?.upgrades?.[id] || 0;
  return u && lvl < u.max ? u.base * (lvl + 1) : null;
}

export function buyRiftUpgrade(S, id) {
  const cost = riftUpgradeCost(S, id);
  if (cost == null || S.rift.shards < cost) return false;
  S.rift.shards -= cost; S.rift.upgrades[id]++;
  return true;
}
