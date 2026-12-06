// Шахта и плавка: mine ore veins with a drill, pick ores for the crucible, run three forging minigames
// (мехи → заливка → ковка) and get a weapon whose power comes from the ore mix × the quality of your work.
// The genre loop of mining/forging games, in our own cyber setting. Pure functions over S.mine; rng is a parameter.

/** Ores from common to rare: `mult` scales the weapon, `w` is the drop weight, `tier` the drill level a vein of it needs. */
export const ORES = [
  {id: 'scrap', n: 'Медный лом', c: '#c8875a', mult: 1, w: 46, tier: 0},
  {id: 'cobalt', n: 'Кобальт', c: '#4f7dff', mult: 1.2, w: 26, tier: 0},
  {id: 'quartz', n: 'Неон-кварц', c: '#00f0ff', mult: 1.45, w: 14, tier: 1, trait: 'Неоновый блеск: +5% мощи'},
  {id: 'titan', n: 'Титан', c: '#b8c4d6', mult: 1.75, w: 8, tier: 2},
  {id: 'plasmite', n: 'Плазмит', c: '#ff3d6e', mult: 2.15, w: 4, tier: 3, trait: 'Плазменный жар: +10% мощи'},
  {id: 'qcore', n: 'Квант-ядро', c: '#b06bff', mult: 2.7, w: 1.6, tier: 4, trait: 'Квантовый резонанс: +15% мощи'},
  {id: 'starsteel', n: 'Звёздная сталь', c: '#ffcc33', mult: 3.4, w: 0.4, tier: 5, trait: 'Звёздная закалка: +25% мощи'},
];
const TRAIT_BONUS = {quartz: 0.05, plasmite: 0.1, qcore: 0.15, starsteel: 0.25};

/** Drill upgrades: a higher level breaks harder veins, hits harder and finds rarer ore. */
export const DRILLS = [
  {n: 'Ручной бур', power: 1, luck: 0, cost: 0},
  {n: 'Пневмобур', power: 1.6, luck: 0.15, cost: 600},
  {n: 'Лазерный бур', power: 2.5, luck: 0.3, cost: 4000},
  {n: 'Плазменный бур', power: 4, luck: 0.5, cost: 25000},
  {n: 'Квантовый бур', power: 6.5, luck: 0.75, cost: 150000},
  {n: 'Звёздный бур', power: 10, luck: 1, cost: 900000},
];
export const CRUCIBLE = {min: 1, max: 5};

/** Quality of the forging work (0..1 average of the three minigames) → tier and power multiplier. */
export const QUALITY = [
  {min: 0, n: 'Грубая', mult: 1, c: '#8b97ad'},
  {min: 0.5, n: 'Хорошая', mult: 1.25, c: '#4ade80'},
  {min: 0.75, n: 'Отличная', mult: 1.5, c: '#38bdf8'},
  {min: 0.9, n: 'Великолепная', mult: 1.8, c: '#b06bff'},
  {min: 0.97, n: 'Идеальная', mult: 2, c: '#ffcc33'},
];
export const qualityOf = score => [...QUALITY].reverse().find(q => score >= q.min);

export const oreById = id => ORES.find(o => o.id === id);
export const freshMine = () => ({drill: 0, ores: {}, vein: null, smelts: 0, best: 0});

const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || 0));
export function sanitizeMine(m) {
  const out = freshMine();
  if (!m || typeof m !== 'object' || Array.isArray(m)) return out;
  out.drill = int(m.drill, 0, DRILLS.length - 1);
  for (const o of ORES) { const n = int(m.ores?.[o.id], 0, 1e6); if (n) out.ores[o.id] = n; }
  if (m.vein && ORES.some(o => o.id === m.vein.ore)) {
    const maxHp = int(m.vein.maxHp, 1, 1e6);
    out.vein = {ore: m.vein.ore, maxHp, hp: Math.max(1, Math.min(maxHp, int(m.vein.hp, 1, maxHp)))};
  }
  out.smelts = int(m.smelts, 0, Number.MAX_SAFE_INTEGER);
  out.best = int(m.best, 0, Number.MAX_SAFE_INTEGER);
  return out;
}

/** A new vein: its ore is rolled by weight among the ores the drill can reach, rarer veins are tougher. */
export function newVein(M, rng = Math.random) {
  const d = DRILLS[M.drill], pool = ORES.filter(o => o.tier <= M.drill);
  const weights = pool.map(o => o.w * (o.tier ? 1 + d.luck * o.tier : 1));
  let x = rng() * weights.reduce((a, b) => a + b, 0), ore = pool[0];
  for (let i = 0; i < pool.length; i++) if ((x -= weights[i]) < 0) { ore = pool[i]; break; }
  const maxHp = Math.round(6 * (1 + ore.tier * 0.9) * (ore.mult));
  return (M.vein = {ore: ore.id, maxHp, hp: maxHp});
}

/** One drill hit. Returns {ore, amount} when the vein breaks (and a new one appears), else null. */
export function drillHit(M, rng = Math.random) {
  if (!M.vein) newVein(M, rng);
  M.vein.hp -= DRILLS[M.drill].power;
  if (M.vein.hp > 0) return null;
  const ore = M.vein.ore, amount = 1 + (rng() < 0.35 ? 1 : 0) + (rng() < 0.1 ? 1 : 0);
  M.ores[ore] = (M.ores[ore] || 0) + amount;
  newVein(M, rng);
  return {ore: oreById(ore), amount};
}

export const drillCost = M => DRILLS[M.drill + 1]?.cost ?? null;

/** What a crucible of ores ({id: count}) would give before the minigames: base multiplier and trait. */
export function crucibleInfo(pick) {
  const items = Object.entries(pick).filter(([, n]) => n > 0).map(([id, n]) => ({o: oreById(id), n})).filter(x => x.o);
  const count = items.reduce((t, x) => t + x.n, 0);
  if (!count) return {count: 0, mult: 0, trait: null};
  const avg = items.reduce((t, x) => t + x.o.mult * x.n, 0) / count;
  const rarest = items.reduce((b, x) => (x.o.mult > b.o.mult ? x : b));
  const trait = TRAIT_BONUS[rarest.o.id] ? {n: rarest.o.trait, bonus: TRAIT_BONUS[rarest.o.id]} : null;
  // More ore makes a heavier, stronger weapon, with diminishing returns.
  return {count, mult: avg * (1 + 0.18 * (count - 1)) * (1 + (trait?.bonus || 0)), trait, rarest: rarest.o};
}

/**
 * Spend the picked ores and produce the weapon's power: base (from the location's normal forge power) × ore mix × quality.
 * `scores` are the three minigame results in 0..1. Returns null if the ores are not in stock.
 */
export function smelt(M, pick, scores, basePower) {
  const info = crucibleInfo(pick);
  if (info.count < CRUCIBLE.min || info.count > CRUCIBLE.max) return null;
  for (const [id, n] of Object.entries(pick)) if (n > 0 && (M.ores[id] || 0) < n) return null;
  for (const [id, n] of Object.entries(pick)) if (n > 0) { M.ores[id] -= n; if (!M.ores[id]) delete M.ores[id]; }
  const score = Math.max(0, Math.min(1, scores.reduce((a, b) => a + b, 0) / scores.length));
  const q = qualityOf(score);
  const power = Math.max(1, Math.round(basePower * info.mult * q.mult));
  M.smelts++; M.best = Math.max(M.best, power);
  return {power, quality: q, score, info};
}
