import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshCity, sanitizeCity, pickFaction, operate, collect, clockSync, income, accrued, upgradeNode, upgradeNet, coolHeat, opChance,
  DISTRICTS, OP_CAP, OP_REGEN, nodeCost} from '../src/engine/city.js';

const T0 = 1_700_000_000_000, H = 3600000;
const city = () => { const C = freshCity(T0); pickFaction(C, 'yakuza', T0); return C; };

test('a side gets its home district and income', () => {
  const C = city();
  assert.equal(C.owners.crimson, 'yakuza');
  assert.equal(income(C), 6);
  assert.equal(pickFaction(C, 'corps', T0), false, 'the side is chosen once');
});

test('operations only reach neighbours, cost influence and capture at 100%', () => {
  const C = city();
  assert.equal(operate(C, 'ghost', 'ghost', () => 0, T0).error, 'blocked', 'not linked to crimson');
  const inf = C.influence;
  const r = operate(C, 'arcade', 'pressure', () => 0, T0);
  assert.ok(r.ok && r.progress > 0);
  assert.equal(C.operations, 2);
  assert.equal(C.influence, inf - 14 + 4 + 2);
  operate(C, 'arcade', 'pressure', () => 0, T0);
  const cap = operate(C, 'arcade', 'pressure', () => 0, T0);
  assert.equal(cap.captured?.id, 'arcade');
  assert.equal(C.owners.arcade, 'yakuza');
  assert.equal(operate(C, 'glass', 'ghost', () => 0, T0).error, 'Нужны операция и влияние', 'out of operations');
});

test('a failed operation raises the heat; odds are clamped', () => {
  const C = city();
  const r = operate(C, 'arcade', 'ghost', () => 0.999, T0);
  assert.equal(r.ok, false);
  assert.ok(C.heat >= 15);
  const d = DISTRICTS.find(x => x.id === 'core');
  C.heat = 100;
  assert.ok(opChance(C, d, 'pressure') >= 0.22);
});

test('operations regenerate, heat cools, the bank caps at 72 h', () => {
  const C = city();
  C.operations = 0; C.opAt = T0; C.heat = 50; C.heatAt = T0;
  clockSync(C, T0 + 2 * OP_REGEN + 1000);
  assert.equal(C.operations, 2);
  assert.ok(C.heat < 50);
  clockSync(C, T0 + 100 * OP_REGEN);
  assert.equal(C.operations, OP_CAP);
  assert.equal(accrued(C, T0 + 500 * H).credits, 6 * 72);
  const bank = collect(C, T0 + 10 * H);
  assert.equal(bank.credits, 60);
  assert.equal(collect(C, T0 + 10 * H), null, 'nothing left right after collecting');
});

test('node and network upgrades spend influence', () => {
  const C = city();
  C.influence = 100;
  assert.ok(upgradeNode(C, 'crimson'));
  assert.equal(C.influence, 100 - nodeCost(1));
  assert.equal(upgradeNode(C, 'arcade'), false, 'not ours');
  assert.ok(upgradeNet(C, 'relay'));
  assert.ok(income(C) > 6);
  C.heat = 40;
  assert.ok(coolHeat(C, T0));
  assert.equal(C.heat, 8);
});

test('a hostile save is cleaned', () => {
  const C = sanitizeCity({faction: 'hacker', owners: {core: 'yakuza', nowhere: 'corps', arcade: '<img>'}, levels: {core: 99}, operations: 1e9,
    influence: -5, opAt: T0 * 10, upgrades: {relay: 50, evil: 3}}, T0);
  assert.equal(C.faction, null);
  assert.deepEqual(C.owners, {core: 'yakuza'});
  assert.equal(C.levels.core, 3);
  assert.equal(C.operations, OP_CAP);
  assert.equal(C.influence, 0);
  assert.equal(C.opAt, T0, 'future timestamps clamp to now');
  assert.deepEqual(C.upgrades, {recon: 0, relay: 3, signal: 0});
});
