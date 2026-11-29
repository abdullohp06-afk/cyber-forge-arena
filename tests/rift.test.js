import test from 'node:test';
import assert from 'node:assert/strict';
import {freshRift, sanitizeRift, startRun, resolveNode, fightGuardian, extract, collapse, riftUpgradeCost, buyRiftUpgrade, RIFT_DEPTH} from '../src/engine/rift.js';

const save = () => ({arsenal: [{power: 100}], rift: freshRift()});
const mid = () => 0.5;

test('a run needs a weapon and only one runs at a time', () => {
  assert.equal(startRun({arsenal: [], rift: freshRift()}), false);
  const S = save();
  assert.ok(startRun(S)); assert.equal(S.rift.run.hull, 100);
  assert.equal(startRun(S), false);
  const T = save(); T.rift.upgrades.hull = 2; startRun(T); assert.equal(T.rift.run.hull, 128, 'Живой корпус adds 14 per level');
});

test('safe nodes win and bank loot; the guardian pays the whole haul and ends the run', () => {
  const S = save(); startRun(S);
  for (let i = 0; i < RIFT_DEPTH; i++) assert.ok(resolveNode(S, 1000, 'salvage', mid).won, `node ${i}`);
  assert.equal(S.rift.run.depth, RIFT_DEPTH);
  assert.equal(resolveNode(S, 1000, 'salvage', mid), null, 'no sixth route node: the guardian is next');
  const held = S.rift.run.heldShards, r = fightGuardian(S, 1000, () => 0.99);
  assert.ok(r.won); assert.equal(r.shards, held + 18 + RIFT_DEPTH * 2);
  assert.equal(S.rift.run, null); assert.equal(S.rift.wins, 1); assert.equal(S.rift.best, RIFT_DEPTH + 1);
});

const seq = (...xs) => { let i = 0; return () => xs[i++ % xs.length]; };   // rolls: player first, then the guard

test('a lost node chips the hull by route and depth, and keeps the haul', () => {
  const S = save(); startRun(S); S.rift.run.depth = 4; S.rift.run.heldShards = 10;
  const r = resolveNode(S, 80, 'anomaly', seq(0, 0.99));          // weakest player roll vs strongest guard roll
  assert.equal(r.won, false);
  assert.equal(S.rift.run.hull, 100 - 34 - 4 * 2);
  assert.deepEqual([S.rift.run.depth, S.rift.run.heldShards], [4, 10]);
  assert.ok(S.rift.run.resonance > 0, 'a loss still charges a little resonance');
});

test('extract keeps 65% (80% at the guardian), a collapse 25%', () => {
  const T = save(); startRun(T); Object.assign(T.rift.run, {heldShards: 100, heldCredits: 40, depth: 2});
  assert.deepEqual(extract(T), {shards: 65, credits: 26, depth: 2}); assert.equal(T.rift.run, null); assert.equal(T.rift.shards, 65);
  const G = save(); startRun(G); Object.assign(G.rift.run, {heldShards: 100, depth: RIFT_DEPTH});
  assert.equal(extract(G).shards, 80);
  const U = save(); startRun(U); U.rift.run.heldShards = 100;
  assert.equal(collapse(U).shards, 25);
});

test('gear costs base × next level and caps at max', () => {
  const S = save(); S.rift.shards = 1000;
  assert.equal(riftUpgradeCost(S, 'edge'), 8);
  for (let i = 0; i < 5; i++) assert.ok(buyRiftUpgrade(S, 'edge'));
  assert.equal(S.rift.upgrades.edge, 5); assert.equal(riftUpgradeCost(S, 'edge'), null); assert.equal(buyRiftUpgrade(S, 'edge'), false);
  assert.equal(S.rift.shards, 1000 - 8 * (1 + 2 + 3 + 4 + 5));
  const P = save(); assert.equal(buyRiftUpgrade(P, 'pulse'), false, 'not enough shards');
});

test('rift state from a file is clamped', () => {
  const r = sanitizeRift({shards: -3, best: 99, upgrades: {edge: 9, junk: 4}, run: {depth: 2, hull: 999, relics: ['aegis', 'fake'], heldShards: 'x'}});
  assert.deepEqual([r.shards, r.best, r.upgrades.edge, 'junk' in r.upgrades, r.run.hull, r.run.relics, r.run.heldShards], [0, 6, 5, false, 180, ['aegis'], 0]);
  assert.equal(sanitizeRift({run: {depth: 9}}).run, null);
});
