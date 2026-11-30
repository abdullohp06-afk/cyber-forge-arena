// Карта мегаполиса (CITY CONTROL): a strategic layer. Pick a side, capture districts next to your network with
// influence operations, level the nodes up, and collect the credits the network earns while you are away (72 h cap).
// Operations regenerate over time; loud ones raise the heat trace, which hurts the odds until it cools down.
// Pure functions over S.city; `now` and `rng` are parameters so the rules are testable.

export const OP_CAP = 5;
export const OP_REGEN = 90 * 60 * 1000;
const HEAT_COOL_MS = 6 * 60 * 1000;          // −1% heat every 6 minutes
const BANK_CAP_H = 72;

export const CITY_FACTIONS = {
  yakuza: {name: 'Нео-Якудза', color: '#ff3b6b', home: 'crimson', emoji: '⛩️', perk: 'Больше шансов пройти охрану районов.'},
  corps: {name: 'Техно-Корпы', color: '#38bdf8', home: 'glass', emoji: '🏙️', perk: 'Операции захвата продвигаются быстрее.'},
  abyss: {name: 'Дети Бездны', color: '#c084fc', home: 'ghost', emoji: '🌌', perk: 'Тихие операции проходят успешнее.'},
};
const FIDS = Object.keys(CITY_FACTIONS);

export const DISTRICTS = [
  {id: 'arcade', name: 'Неоновые аркады', icon: '🎮', code: 'A-01', rival: 'corps', guard: 8, income: 5, links: ['crimson', 'glass']},
  {id: 'crimson', name: 'Алый квартал', icon: '⛩️', code: 'A-02', rival: 'yakuza', guard: 13, income: 6, links: ['arcade', 'core']},
  {id: 'lunar', name: 'Лунный рынок', icon: '🌙', code: 'B-01', rival: 'abyss', guard: 11, income: 5, links: ['core', 'garden']},
  {id: 'glass', name: 'Стеклянная гавань', icon: '🏙️', code: 'B-02', rival: 'corps', guard: 19, income: 8, links: ['arcade', 'core', 'harbor']},
  {id: 'core', name: 'Сердце мегаполиса', icon: '💠', code: 'N-00', rival: null, guard: 28, income: 15, links: ['crimson', 'glass', 'lunar', 'foundry']},
  {id: 'foundry', name: 'Титановый завод', icon: '⚙️', code: 'B-03', rival: 'corps', guard: 20, income: 9, links: ['core', 'garden', 'ghost']},
  {id: 'harbor', name: 'Затонувший порт', icon: '⚓', code: 'C-01', rival: 'abyss', guard: 14, income: 6, links: ['glass', 'garden']},
  {id: 'garden', name: 'Сад голограмм', icon: '🌸', code: 'C-02', rival: null, guard: 10, income: 6, links: ['harbor', 'lunar', 'foundry', 'ghost']},
  {id: 'ghost', name: 'Терминал-призрак', icon: '👁️', code: 'C-03', rival: 'abyss', guard: 18, income: 8, links: ['foundry', 'garden']},
];
export const NET_UPGRADES = {
  recon: {icon: '⌖', name: 'Сканер слабых мест', text: '+7% к успеху операций за уровень.', costs: [18, 34, 55]},
  relay: {icon: '⌁', name: 'Кредитный ретранслятор', text: '+12% дохода со всей сети за уровень.', costs: [22, 40, 64]},
  signal: {icon: 'ϟ', name: 'Усилитель сигнала', text: '+6 влияния при успехе за уровень.', costs: [20, 38, 60]},
};
export const PROGRAMS = [
  {id: 'ghost', icon: '◌', name: 'Тихий перехват', cost: 8, amount: 24, heat: 3, base: 0.92},
  {id: 'pressure', icon: '⚡', name: 'Прямое давление', cost: 14, amount: 43, heat: 25, base: 0.78},
  {id: 'spoof', icon: '⌁', name: 'Подмена сигнала', cost: 11, amount: 31, heat: -10, base: 0.85},
];
export const NODE_MAX = 3;
export const nodeCost = level => 12 + (level - 1) * 10;
export const COOL_COST = 5;

export const freshCity = (now = Date.now()) => ({faction: null, owners: {}, levels: {}, progress: {}, operations: 3, opAt: now, heat: 0, heatAt: now,
  influence: 45, lastCollectAt: now, totalCredits: 0, upgrades: {recon: 0, relay: 0, signal: 0}});

const n = (v, max = Number.MAX_SAFE_INTEGER) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.floor(Number(v)))) : 0;
/** City state from a save (or an imported file): unknown districts and factions dropped, numbers clamped. */
export function sanitizeCity(c, now = Date.now()) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return freshCity(now);
  const owners = {}, levels = {}, progress = {};
  for (const d of DISTRICTS) {
    if (FIDS.includes(c.owners?.[d.id])) owners[d.id] = c.owners[d.id];
    levels[d.id] = Math.max(1, n(c.levels?.[d.id], NODE_MAX));
    progress[d.id] = n(c.progress?.[d.id], 100);
  }
  const t = v => Math.min(now, n(v) || now);        // a timestamp from the future would freeze the clocks
  return {faction: FIDS.includes(c.faction) ? c.faction : null, owners, levels, progress,
    operations: n(c.operations, OP_CAP), opAt: t(c.opAt), heat: n(c.heat, 100), heatAt: t(c.heatAt), influence: n(c.influence),
    lastCollectAt: t(c.lastCollectAt), totalCredits: n(c.totalCredits),
    upgrades: Object.fromEntries(Object.keys(NET_UPGRADES).map(k => [k, n(c.upgrades?.[k], 3)]))};
}

export function pickFaction(C, id, now = Date.now()) {
  if (!CITY_FACTIONS[id] || C.faction) return false;
  C.faction = id;
  const home = CITY_FACTIONS[id].home;
  C.owners[home] = id; C.levels[home] = 1; C.lastCollectAt = now;
  return true;
}

/** Regenerate operations and cool the heat trace up to `now`. */
export function clockSync(C, now = Date.now()) {
  if (C.operations < OP_CAP) {
    const gained = Math.floor((now - C.opAt) / OP_REGEN);
    if (gained > 0) {
      C.operations = Math.min(OP_CAP, C.operations + gained);
      C.opAt = C.operations === OP_CAP ? now : C.opAt + gained * OP_REGEN;
    }
  } else C.opAt = now;
  const cooled = Math.floor((now - C.heatAt) / HEAT_COOL_MS);
  if (cooled > 0) { C.heat = Math.max(0, C.heat - cooled); C.heatAt += cooled * HEAT_COOL_MS; }
}

export const isOurs = (C, id) => !!C.faction && C.owners[id] === C.faction;
export const owned = C => DISTRICTS.filter(d => isOurs(C, d.id));
export const reachable = (C, d) => isOurs(C, d.id) || d.links.some(id => isOurs(C, id));
export const nodeIncome = (C, d) => Math.floor((d.income + ((C.levels[d.id] || 1) - 1) * 5) * (1 + C.upgrades.relay * 0.12));
export const income = C => owned(C).reduce((t, d) => t + nodeIncome(C, d), 0);
/** Credits banked since the last collection (72 h at most). */
export function accrued(C, now = Date.now()) {
  const hours = Math.min(BANK_CAP_H, Math.max(0, (now - C.lastCollectAt) / 3600000));
  return {hours, credits: Math.floor(income(C) * hours)};
}
export function opChance(C, d, programId) {
  const p = PROGRAMS.find(x => x.id === programId);
  let r = p.base - d.guard / 100 + C.upgrades.recon * 0.07 - Math.max(0, C.heat - 60) * 0.003;
  if (C.faction === 'yakuza') r += 0.035;
  if (C.faction === 'abyss' && programId === 'ghost') r += 0.06;
  return Math.max(0.22, Math.min(0.98, r));
}

/** One influence operation on a reachable foreign district. Returns what happened, or {error}. */
export function operate(C, districtId, programId, rng = Math.random, now = Date.now()) {
  clockSync(C, now);
  const d = DISTRICTS.find(x => x.id === districtId), p = PROGRAMS.find(x => x.id === programId);
  if (!d || !p || !C.faction || isOurs(C, d.id) || !reachable(C, d)) return {error: 'blocked'};
  if (C.operations < 1 || C.influence < p.cost) return {error: 'Нужны операция и влияние'};
  const chance = opChance(C, d, p.id);       // the odds shown on the button are the odds rolled
  if (C.operations === OP_CAP) C.opAt = now;
  C.operations--;
  C.influence -= p.cost;
  C.heat = Math.max(0, Math.min(100, C.heat + Math.max(-10, p.heat - C.upgrades.signal * 2)));
  C.heatAt = now;
  if (rng() > chance) {
    C.heat = Math.min(100, C.heat + 12);
    return {ok: false, alarm: C.heat >= 80};
  }
  const power = Math.round(p.amount * (C.faction === 'corps' ? 1.15 : 1) + C.upgrades.signal * 6);
  const next = Math.min(100, (C.progress[d.id] || 0) + power);
  C.influence += 4 + C.upgrades.signal * 6 + (C.faction === 'yakuza' ? 2 : 0);
  if (next < 100) { C.progress[d.id] = next; return {ok: true, progress: next}; }
  C.owners[d.id] = C.faction; C.levels[d.id] = 1; C.progress[d.id] = 0; C.influence += 18;
  return {ok: true, captured: d};
}

/** Take the banked credits (the caller pays them out). Also grants influence for the time the network ran. */
export function collect(C, now = Date.now()) {
  const bank = accrued(C, now);
  if (bank.credits < 1) return null;
  C.influence += Math.floor(bank.hours * owned(C).length * 0.5);
  C.totalCredits += bank.credits;
  C.lastCollectAt = now;
  return bank;
}

export function coolHeat(C, now = Date.now()) {
  if (C.heat < 8 || C.influence < COOL_COST) return false;
  C.heat = Math.max(0, C.heat - 32); C.influence -= COOL_COST; C.heatAt = now;
  return true;
}
export function upgradeNode(C, id) {
  const level = C.levels[id] || 1;
  if (!isOurs(C, id) || level >= NODE_MAX || C.influence < nodeCost(level)) return false;
  C.influence -= nodeCost(level); C.levels[id] = level + 1;
  return true;
}
export function upgradeNet(C, id) {
  const u = NET_UPGRADES[id], cost = u?.costs[C.upgrades[id]];
  if (cost == null || C.influence < cost) return false;
  C.influence -= cost; C.upgrades[id]++;
  return true;
}
