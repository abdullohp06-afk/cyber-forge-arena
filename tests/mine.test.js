import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshMine, newVein, drillHit, crucibleInfo, smelt, qualityOf, sanitizeMine, ORES, DRILLS} from '../src/engine/mine.js';

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('a starting drill only finds the ores it can reach', () => {
  const M = freshMine();
  for (let i = 0; i < 200; i++) assert.ok(['scrap', 'cobalt'].includes(newVein(M).ore));
  M.drill = 5;
  const seen = new Set(); for (let i = 0; i < 3000; i++) seen.add(newVein(M).ore);
  assert.ok(seen.has('starsteel') && seen.size === ORES.length);
});

test('hitting a vein breaks it and drops ore', () => {
  const M = freshMine(); newVein(M, () => 0);
  let drop = null, hits = 0;
  while (!drop && hits < 100) { drop = drillHit(M, () => 0.9); hits++; }
  assert.ok(drop && drop.amount >= 1);
  assert.equal(M.ores[drop.ore.id], drop.amount);
  assert.ok(M.vein && M.vein.hp === M.vein.maxHp, 'a fresh vein follows');
});

test('crucible: rarer and more ore is stronger, the rarest ore gives its trait', () => {
  const a = crucibleInfo({scrap: 1}), b = crucibleInfo({scrap: 3}), c = crucibleInfo({scrap: 2, plasmite: 1});
  assert.equal(a.mult, 1);
  assert.ok(b.mult > a.mult && c.mult > b.mult);
  assert.match(c.trait.n, /Плазмен/);
  assert.equal(crucibleInfo({}).count, 0);
});

test('smelting spends the ores, quality scales the power', () => {
  const M = freshMine(); M.ores = {cobalt: 3};
  const rough = smelt(M, {cobalt: 1}, [0.2, 0.3, 0.1], 100);
  const perfect = smelt(M, {cobalt: 1}, [1, 1, 1], 100);
  assert.equal(rough.quality.n, 'Грубая');
  assert.equal(perfect.quality.n, 'Идеальная');
  assert.equal(perfect.power, 2 * rough.power);
  assert.equal(M.ores.cobalt, 1);
  assert.equal(smelt(M, {cobalt: 2}, [1, 1, 1], 100), null, 'not enough ore');
  assert.equal(smelt(M, {cobalt: 1, scrap: 9}, [1], 100), null, 'over the crucible limit');
  assert.equal(qualityOf(0.97).n, 'Идеальная');
});

test('a hostile save is cleaned', () => {
  const M = sanitizeMine({drill: 99, ores: {scrap: -4, cobalt: 3, evil: 5}, vein: {ore: 'nope'}, smelts: 'x'});
  assert.equal(M.drill, DRILLS.length - 1);
  assert.deepEqual(M.ores, {cobalt: 3});
  assert.equal(M.vein, null);
  assert.equal(M.smelts, 0);
});
