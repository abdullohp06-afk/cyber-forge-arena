import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh, exportSave, importSave, sanitizeSave, claimDaily, dailyReady} from '../src/ui/state.js';
import {forge, evaluate} from '../src/engine/forge.js';
import {mulberry32} from './rng.js';

const item = (id, rng) => { const a = forge('neo', rng); return {...a, ...evaluate(a), id}; };

test('export → import round trip keeps the progress', () => {
  const s = fresh(), rng = mulberry32(7);
  s.credits = 777; s.arsenal = [item(1, rng), item(2, rng)]; s.nextId = 3; s.rift.shards = 40;
  const back = importSave(exportSave(s));
  assert.equal(back.credits, 777);
  assert.deepEqual(back.arsenal.map(a => [a.id, a.wp.n, a.power]), s.arsenal.map(a => [a.id, a.wp.n, a.power]));
  assert.equal(back.rift.shards, 40);
});

test('import refuses junk and other games with a message', () => {
  assert.throws(() => importSave('{oops'), /JSON/);
  assert.throws(() => importSave(JSON.stringify({game: 'other', save: {}})), /другой игры/);
  assert.throws(() => importSave(JSON.stringify({hello: 1})), /совместимого/);
  assert.throws(() => importSave(JSON.stringify({v: 99, credits: 1})), /совместимого/);
});

test('a crafted save file cannot smuggle markup or junk numbers', () => {
  const rng = mulberry32(3), good = item(1, rng), evil = {...item(2, rng), wp: {n: '<img src=x onerror=alert(1)>', r: 3}};
  const s = sanitizeSave({v: 2, credits: -5, arsenal: [good, evil, {...good}],
    clan: {name: '<script>x</script>NEON', tag: '<b>', lv: 'a'}, faction: 'hackers',
    runes: [{id: 'void', uid: 'r_1', name: '<svg onload=1>', mult: 99}, {id: 'nope', uid: 'r_2'}],
    boss: {lv: '2', hp: 5}, settings: {theme: 'neon'}, rift: {shards: 'lots', upgrades: {edge: 99}}});
  assert.equal(s.credits, 0);
  assert.deepEqual(s.arsenal.map(a => a.id), [1], 'the forged name and the duplicate id are dropped');
  assert.ok(!/[<>]/.test(JSON.stringify(s.clan)) && s.clan.lv === 1);
  assert.equal(s.faction, null);
  assert.equal(s.runes.length, 1); assert.equal(s.runes[0].mult, 0.35); assert.ok(!s.runes[0].name.includes('<'));
  assert.equal(s.boss, null); assert.equal(s.settings.theme, 'dark');
  assert.equal(s.rift.shards, 0); assert.equal(s.rift.upgrades.edge, 5);
});

test('daily supply: one standard container per UTC day', () => {
  const s = fresh(), day = Date.UTC(2026, 10, 29, 23, 59);
  assert.ok(claimDaily(s, day)); assert.equal(s.boxes.standard, 1);
  assert.ok(!dailyReady(s, day + 30_000)); assert.ok(!claimDaily(s, day + 30_000));
  assert.ok(dailyReady(s, day + 120_000), 'a new UTC day opens a new supply');
});
