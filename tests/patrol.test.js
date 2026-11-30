import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshPatrol, patrolTick, enemyPower, isBoss, stageLabel, sanitizePatrol, killReward} from '../src/engine/patrol.js';

const run = (S, power, secs) => { const all = []; for (let t = 0; t < secs; t += 0.25) all.push(...patrolTick(S, power, 0.25).kills); return all; };

test('labels and bosses', () => {
  assert.equal(stageLabel(1), '1-1');
  assert.equal(stageLabel(10), '1-10');
  assert.equal(stageLabel(11), '2-1');
  assert.ok(isBoss(10) && !isBoss(9));
  assert.ok(enemyPower(10) > enemyPower(11));       // the boss outweighs the next sector's first enemy
  assert.equal(killReward(10), killReward(10));
});

test('a strong squad advances and earns kills', () => {
  const S = {patrol: freshPatrol()};
  const kills = run(S, 1000, 30);
  assert.ok(kills.length >= 5, `kills ${kills.length}`);
  assert.ok(S.patrol.best > 5);
  assert.ok(kills.every(k => k.credits > 0));
});

test('a boss wall sends the squad back to farm, more power breaks it', () => {
  const S = {patrol: {...freshPatrol(), stage: 10, best: 10}};
  const weak = enemyPower(10) * 0.5;                  // enough for stage 9, not for the boss
  const r = patrolTick(S, weak, 0.25);
  assert.ok(r.stuck);
  assert.equal(S.patrol.stage, 9);
  const kills = run(S, weak, 20);
  assert.ok(kills.length > 0 && kills.every(k => k.stage === 9), 'farms stage 9');
  assert.equal(S.patrol.best, 10);
  run(S, enemyPower(10) * 2, 10);
  assert.ok(S.patrol.best > 10, 'boss broken with more power');
  assert.equal(S.patrol.farm, false);
});

test('a long gap is capped, a broken save is cleaned', () => {
  const S = {patrol: freshPatrol()};
  assert.ok(patrolTick(S, 1e9, 3600).kills.length <= 1);
  assert.deepEqual(sanitizePatrol({stage: 99, best: 5, hp: 7, kills: -3, farm: 'x'}), {stage: 5, best: 5, hp: 1, kills: 0, farm: true});
  assert.deepEqual(sanitizePatrol(null), freshPatrol());
});
