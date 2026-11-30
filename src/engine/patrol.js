// Патруль: the squad fights its way through numbered stages on its own while you forge (the idle-RPG loop of the genre).
// Every stage is one enemy; every 10th is a boss. A stronger squad kills faster; a boss it can't break sends it back
// to farm the stage before until the forge makes it stronger. Pure functions over the save.

export const BOSS_EVERY = 10;
export const ENEMIES = ['Дрон-разведчик', 'Кибер-крыса', 'Рейдер-киборг', 'Охранный мех', 'Нейро-паук', 'Ржавый голем', 'Глитч-призрак', 'Плазменный пёс'];
export const BOSSES = ['Страж сектора', 'Титан-экзекутор', 'Королева роя', 'Ядро-надзиратель'];

const NEED = {enemy: 0.35, boss: 0.6};     // the squad needs this share of the enemy's power to win at all
const TTK = 2.4;                           // seconds to kill an enemy of equal power

export const isBoss = stage => stage % BOSS_EVERY === 0;
export const enemyPower = stage => Math.round(40 * 1.13 ** (stage - 1) * (isBoss(stage) ? 2.2 : 1));
export const enemyName = stage => isBoss(stage) ? BOSSES[(stage / BOSS_EVERY - 1) % BOSSES.length] : ENEMIES[(stage - Math.ceil(stage / BOSS_EVERY)) % ENEMIES.length];
/** «3-7»: sector and stage inside it, like the genre shows it. */
export const stageLabel = stage => `${Math.ceil(stage / BOSS_EVERY)}-${(stage - 1) % BOSS_EVERY + 1}`;
export const killReward = stage => Math.round(6 * 1.1 ** (stage - 1) * (isBoss(stage) ? 5 : 1));
export const canBeat = (stage, power) => power >= enemyPower(stage) * (isBoss(stage) ? NEED.boss : NEED.enemy);

export const freshPatrol = () => ({stage: 1, best: 1, hp: 1, kills: 0, farm: false});

const int = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || d));
export function sanitizePatrol(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return freshPatrol();
  const best = int(p.best, 1, 100000, 1);
  return {stage: int(p.stage, 1, best, 1), best, hp: Math.max(0, Math.min(1, Number(p.hp) || 1)), kills: int(p.kills, 0, Number.MAX_SAFE_INTEGER, 0), farm: !!p.farm};
}

/**
 * Advance the fight by `dt` seconds with squad `power`. Mutates S.patrol; returns the kills that happened
 * ([{stage, boss, credits}]) and whether the squad is stuck on a boss. Credits are not added here.
 */
export function patrolTick(S, power, dt) {
  const P = S.patrol, kills = [];
  if (power <= 0 || dt <= 0) return {kills, stuck: false};
  dt = Math.min(dt, 5);                                     // a background tab must not dump minutes of kills at once
  // The frontier stage is the one after the best cleared; farming repeats the one before a boss wall.
  const target = P.farm ? Math.max(1, P.best - 1) : P.best;
  if (P.stage !== target) { P.stage = target; P.hp = 1; }
  if (!canBeat(P.stage, power)) {
    if (P.stage === 1) return {kills, stuck: true};
    P.farm = true; P.stage = Math.max(1, P.best - 1); P.hp = 1;
    return {kills, stuck: true};
  }
  P.hp -= dt / (TTK * enemyPower(P.stage) / power);
  if (P.hp <= 0) {
    const boss = isBoss(P.stage);
    kills.push({stage: P.stage, boss, credits: killReward(P.stage)});
    P.kills++;
    if (!P.farm && P.stage === P.best) P.best++;
    P.hp = 1;
  }
  if (P.farm && canBeat(P.best, power)) { P.farm = false; P.stage = P.best; P.hp = 1; }
  return {kills, stuck: P.farm};
}
