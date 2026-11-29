import test from 'node:test';
import assert from 'node:assert/strict';
import {bossPhase, BOSS_TEMPO, COUNTER_MULT, currentBoss, strikeRaidBoss} from '../src/engine/rpg.js';

test('boss phases split HP into thirds and each phase attacks faster', () => {
  assert.deepEqual([100, 67, 66, 34, 33, 1].map(hp => bossPhase({hp, maxHp: 100})), [1, 1, 2, 2, 3, 3]);
  for (let i = 1; i < BOSS_TEMPO.length; i++) assert.ok(BOSS_TEMPO[i].cycle < BOSS_TEMPO[i - 1].cycle && BOSS_TEMPO[i].tele < BOSS_TEMPO[i - 1].tele);
  for (const t of BOSS_TEMPO) assert.ok(t.tele >= 800 && t.tele < t.cycle, 'the wind-up stays readable on a phone');
});

test('a counter strike multiplies damage, and a kill rolls the boss over', () => {
  const sq = [{power: 5000, el: {n: 'Сталь'}}], orig = Math.random;
  Math.random = () => 0.5;
  try {
    const S1 = {flux: 0}, S2 = {flux: 0};
    const plain = strikeRaidBoss(S1, sq).dmg, counter = strikeRaidBoss(S2, sq, false, COUNTER_MULT).dmg;
    assert.ok(Math.abs(counter - plain * COUNTER_MULT) <= 1, `${counter} vs ${plain}`);
    const S3 = {flux: 0, credits: 0, boss: {lv: 1, hp: 10}};
    const r = strikeRaidBoss(S3, sq);
    assert.ok(r.killed && S3.boss.lv === 2 && currentBoss(S3).hp === currentBoss(S3).maxHp && S3.credits > 0);
  } finally { Math.random = orig; }
});

test('phase rules: armour cuts 20% (flux pierces it), weakness grows per phase, breaking a phase pays out', async () => {
  const {BOSS_PHASES} = await import('../src/engine/rpg.js');
  const plain = [{power: 5000, el: {n: 'Сталь'}}], weak = [{power: 5000, el: {n: 'Ток'}}], orig = Math.random;
  Math.random = () => 0.5;
  try {
    const hit = (hp, squad, flux = false) => strikeRaidBoss({flux: flux ? 1 : 0, credits: 0, boss: {lv: 1, hp}}, squad, flux).dmg;
    const p1 = hit(8000, plain), p2 = hit(5000, plain);           // phase I (armour) vs phase II
    assert.ok(Math.abs(p1 / p2 - 0.8) < 0.01, `${p1} vs ${p2}`);
    assert.ok(Math.abs(hit(8000, plain, true) - p2 * 1.45) <= 1, 'flux ignores the armour');
    assert.ok(Math.abs(hit(5000, weak) / p2 - 2) < 0.01 && Math.abs(hit(2000, weak) / hit(2000, plain) - 2.4) < 0.01);
    const S = {flux: 0, credits: 0, boss: {lv: 1, hp: 7900}};
    const r = strikeRaidBoss(S, [{power: 4000, el: {n: 'Сталь'}}]);   // 3280 dmg: an 8000-HP boss drops from phase I into II
    assert.deepEqual(r.phaseBreaks.map(b => [b.phase.id, b.credits]), [['core', 300]]);
    assert.equal(S.credits, 300); assert.equal(S.boss.damage, r.dmg);
    assert.equal(BOSS_PHASES.length, 3);
  } finally { Math.random = orig; }
});
