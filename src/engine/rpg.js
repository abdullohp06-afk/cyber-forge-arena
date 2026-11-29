// RPG layer: Factions (Syndicates), Clans & Boss Raids (Witcher Bestiary + Flux oils), Rune Chips & Prestige.

export const FACTIONS = [
  {id: 'yakuza', name: 'Нео-Якудза', color: '#ff3b6b', perk: '+12% к мощи на Арене и рейдах', tag: 'КРИТ'},
  {id: 'corps',  name: 'Техно-Корпы', color: '#38bdf8', perk: '+18% кредитов за ковку и контракты', tag: 'ДОХОД'},
  {id: 'abyss',  name: 'Дети Бездны', color: '#c084fc', perk: '+8% к шансу успеха в Оверклоке', tag: 'РИСК'},
];

export const RUNE_POOL = [
  {id: 'vamp',  name: 'Чип Вампира',   stat: '+14% мощи',  mult: 0.14, color: '#fb7185', tier: 'Эпик'},
  {id: 'pierce',name: 'Пробитие IV',   stat: '+18% мощи',  mult: 0.18, color: '#38bdf8', tier: 'Эпик'},
  {id: 'crit',  name: 'Ядро Крита',    stat: '+24% мощи',  mult: 0.24, color: '#f59e0b', tier: 'Легенд.'},
  {id: 'void',  name: 'Руна Бездны',   stat: '+35% мощи',  mult: 0.35, color: '#e879f9', tier: 'Мифик'},
];

export const RAID_BOSSES = [
  {id: 'b1', name: 'ХРОМ-МАНТИКОРА',   weak: 'Ток',    resist: 'Магма', hp: 8000,   reward: 1800, desc: 'Уязвима к Току. Броня режет Магму.'},
  {id: 'b2', name: 'АРАСАКА-ЛЕВИАФАН', weak: 'Неон',   resist: 'Тень',  hp: 22000,  reward: 4200, desc: 'Уязвим к Неону. Тень почти не берёт.'},
  {id: 'b3', name: 'ТИТАН-ОМЕГА',      weak: 'Плазма', resist: 'Ток',   hp: 55000,  reward: 9500, desc: 'Уязвим к Плазме. Заземлён от Тока.'},
  {id: 'b4', name: 'ПРИЗРАК ЯДРА',     weak: 'Кварк',  resist: 'Неон',  hp: 130000, reward: 22000, desc: 'Уязвим к Кварку. Поглощает Неон.'},
  {id: 'b5', name: 'СОЛНЕЧНЫЙ СТРАЖ',  weak: 'Корона', resist: 'Сталь', hp: 280000, reward: 50000, desc: 'Уязвим к Короне. Сталь бесполезна.'},
];

export const BLUEPRINTS = [
  {id: 'bp_epic', name: 'Чертёж: Эпический клинок', scrapCost: 5, tries: 35, desc: 'Гарантированный мощный крафт (лучший из 35).'},
  {id: 'bp_leg',  name: 'Чертёж: Легендарное ядро', scrapCost: 15, tries: 180, desc: 'Топовый крафт (лучший из 180 вариантов).'},
];

export function factionBonuses(S) {
  const f = S.faction;
  return {
    arenaMult: f === 'yakuza' ? 1.12 : 1,
    creditMult: f === 'corps' ? 1.18 : 1,
    ocBonus: f === 'abyss' ? 0.08 : 0,
    prestigeMult: 1 + (S.prestige || 0) * 0.25,
    clanMult: S.clan ? 1 + (S.clan.lv - 1) * 0.06 : 1,
  };
}

export function currentBoss(S) {
  const lv = S.boss?.lv || 1;
  const tpl = RAID_BOSSES[(lv - 1) % RAID_BOSSES.length];
  const scale = Math.pow(1.45, Math.floor((lv - 1) / RAID_BOSSES.length));
  const maxHp = Math.round(tpl.hp * scale);
  const hp = S.boss?.hp != null ? Math.min(S.boss.hp, maxHp) : maxHp;
  return {...tpl, lv, maxHp, hp, reward: Math.round(tpl.reward * scale), damage: Math.max(0, Math.floor(S.boss?.damage || 0))};
}

/** Phase by remaining HP: I above 2/3, II above 1/3, III (rage) below. Each phase speeds up the attack rhythm. */
export const bossPhase = b => (b.hp / b.maxHp > 2 / 3 ? 1 : b.hp / b.maxHp > 1 / 3 ? 2 : 3);
/** Attack rhythm per phase, ms: one telegraphed slam every `cycle`, readable for `tele` before it lands. */
export const BOSS_TEMPO = [{cycle: 4200, tele: 1200}, {cycle: 3400, tele: 1000}, {cycle: 2700, tele: 850}];
export const COUNTER_MULT = 1.5;                       // a strike inside the telegraph window breaks the boss's wind-up
/** What each phase changes in the fight (bossPhase - 1 indexes it). Flux pierces the armour. */
export const BOSS_PHASES = [
  {id: 'armor', name: 'ЭКЗО-БРОНЯ', desc: 'Панцирь гасит 20% урона. Флюс пробивает защиту.', damageMult: 0.8, weakMult: 1.6},
  {id: 'core', name: 'ОТКРЫТОЕ ЯДРО', desc: 'Защитный контур разрушен. Уязвимая стихия бьёт ×2.', damageMult: 1, weakMult: 2},
  {id: 'collapse', name: 'КРИТИЧЕСКИЙ КОЛЛАПС', desc: 'Босс в ярости: атаки чаще, уязвимость бьёт ×2.4.', damageMult: 1.25, weakMult: 2.4},
];
export const phaseOf = b => BOSS_PHASES[bossPhase(b) - 1];

export function strikeRaidBoss(S, squadItems, useFlux = false, mult = 1) {
  const b = currentBoss(S), phase = phaseOf(b);
  const fb = factionBonuses(S), edge = 1 + 0.02 * (S.rift?.upgrades?.edge || 0), extractor = 1 + 0.02 * (S.rift?.upgrades?.extractor || 0);
  const flux = useFlux && (S.flux || 0) > 0;
  let dmg = 0;
  let weakHit = false;
  for (const w of squadItems) {
    let p = w.power * fb.arenaMult * fb.prestigeMult * fb.clanMult * edge;
    if (w.el?.n === b.weak) { p *= phase.weakMult; weakHit = true; }
    else if (w.el?.n === b.resist) p *= 0.65;
    dmg += p;
  }
  const armor = flux ? Math.max(1, phase.damageMult) : phase.damageMult;
  dmg = Math.max(120, Math.round(dmg * armor * mult * (0.9 + Math.random() * 0.25)));
  if (flux) {
    S.flux--;
    dmg = Math.round(dmg * 1.45);
  }
  const left = Math.max(0, b.hp - dmg);
  // Breaking into a new phase pays out on the spot: 300 ⚡ × phase number, 1 scrap, war points.
  const phaseBreaks = [];
  if (left > 0) for (let i = bossPhase(b); i < bossPhase({hp: left, maxHp: b.maxHp}); i++) {
    const br = {phase: BOSS_PHASES[i], credits: Math.round(300 * i * extractor), scrap: 1, warPts: 40 * i};
    phaseBreaks.push(br);
    S.credits += br.credits; S.scrap = (S.scrap || 0) + br.scrap; S.warPts = (S.warPts || 0) + br.warPts;
  }
  let killed = false, runeDrop = null;
  const reward = Math.round(b.reward * extractor);
  if (left <= 0) {
    killed = true;
    S.credits += reward;
    S.flux = (S.flux || 0) + 1;
    S.scrap = (S.scrap || 0) + 2;
    S.warPts = (S.warPts || 0) + 150;
    // Drop a random rune chip
    const r = RUNE_POOL[Math.floor(Math.random() * RUNE_POOL.length)];
    runeDrop = {...r, uid: 'r_' + Date.now() + '_' + Math.floor(Math.random() * 999)};
    S.runes = S.runes || [];
    S.runes.push(runeDrop);
    const nextLv = b.lv + 1;
    const nextTpl = RAID_BOSSES[(nextLv - 1) % RAID_BOSSES.length];
    const nextScale = Math.pow(1.45, Math.floor((nextLv - 1) / RAID_BOSSES.length));
    S.boss = {lv: nextLv, hp: Math.round(nextTpl.hp * nextScale), damage: 0};
  } else {
    S.boss = {lv: b.lv, hp: left, damage: b.damage + dmg};
  }
  return {dmg, weakHit, killed, phase, phaseBreaks, reward: killed ? reward : 0, runeDrop, boss: currentBoss(S)};
}

export function socketRune(S, itemId, runeUid) {
  const item = S.arsenal.find(x => x.id === itemId);
  const idx = (S.runes || []).findIndex(r => r.uid === runeUid);
  if (!item || idx < 0) return {ok: false};
  const rune = S.runes[idx];
  S.runes.splice(idx, 1);
  if (item.rune) S.runes.push(item.rune); // return old rune to bag
  if (!item.basePower) item.basePower = item.power;
  item.rune = rune;
  item.runeBonus = Math.round(item.basePower * rune.mult);
  const ocStep = item.oc ? (item.power - (item.runeBonus || 0)) : item.basePower;
  item.power = Math.max(item.basePower, ocStep) + item.runeBonus;
  return {ok: true, item, rune};
}

export function canPrestige(S) {
  return S.unlocked.length >= 5;
}

export function doPrestige(S) {
  if (!canPrestige(S)) return false;
  S.prestige = (S.prestige || 0) + 1;
  S.credits = 500 * S.prestige;
  S.loc = 'neo';
  S.unlocked = ['neo'];
  S.up = {mult: 0, luck: 0, reactor: 0, auto: 0, strike: 0};
  S.flux = (S.flux || 0) + 3;
  // Keep trophies, arsenal top-3, faction, clan, runes, achievements, dex!
  S.arsenal = [...S.arsenal].sort((a, b) => b.power - a.power).slice(0, 3);
  return true;
}
